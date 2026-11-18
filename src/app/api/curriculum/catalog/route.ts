import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getCurriculumContext } from '@/lib/curriculum-server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  catalogJurisdictions,
  catalogSubjects,
  catalogBundles,
} from '@/lib/curriculum-catalog-server'
import { catalogSelection, customBundle, mergeClassAssignments } from '@/lib/curriculum-catalog'
import { isUuid } from '@/lib/curriculum'
export const runtime = 'nodejs'
export const maxDuration = 60
export async function GET(req: NextRequest) {
  const c = await getCurriculumContext()
  if ('error' in c) return NextResponse.json({ error: c.error }, { status: c.status })
  try {
    if (!req.nextUrl.searchParams.has('jurisdiction'))
      return NextResponse.json(
        { jurisdictions: await catalogJurisdictions() },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    let selection
    try {
      selection = catalogSelection(Object.fromEntries(req.nextUrl.searchParams))
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 })
    }
    return NextResponse.json(
      {
        subjects: await catalogSubjects(selection.jurisdiction, selection.grade),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch {
    return NextResponse.json(
      {
        error: 'The curriculum library could not be loaded. Please try again.',
      },
      { status: 503 },
    )
  }
}
export async function POST(req: NextRequest) {
  const c = await getCurriculumContext()
  if ('error' in c) return NextResponse.json({ error: c.error }, { status: c.status })
  try {
    if (Number(req.headers.get('content-length') || 0) > 3000000)
      return NextResponse.json({ error: 'Choose fewer subjects at a time.' }, { status: 413 })
    const body = await req.json()
    if (!isUuid(body.classId)) throw new Error('Choose a class for this curriculum.')
    const { data: targetClass, error: classError } = await c.db
      .from('school_classes')
      .select('id,name,grouping,student_ids,guide_ids,assignments,version')
      .eq('id', body.classId)
      .eq('school_id', c.schoolId)
      .eq('archived', false)
      .maybeSingle()
    if (classError)
      return NextResponse.json(
        { error: 'The selected class could not be loaded.' },
        { status: 503 },
      )
    if (!targetClass)
      throw new Error('Choose an active class in your school before assigning curriculum.')
    if (!['same_age', 'mixed_age'].includes(targetClass.grouping))
      throw new Error('Choose same-age or mixed-age grouping for this class before assigning curriculum.')
    if (!targetClass.guide_ids?.length)
      throw new Error('Assign a teacher or guide to this class before assigning curriculum.')
    let bundles
    if (body.mode === 'custom') {
      if (!isUuid(body.requestId)) throw new Error('Refresh this draft before saving.')
      bundles = [customBundle(body.draft, `custom:${body.requestId}`)]
      bundles[0].key += `:${createHash('sha256')
        .update(
          JSON.stringify({
            name: bundles[0].name,
            plan: bundles[0].plan,
            activities: bundles[0].activities,
          }),
        )
        .digest('hex')}`
    } else {
      const selection = catalogSelection(body)
      if (
        !Array.isArray(body.selections) ||
        body.selections.length < 1 ||
        body.selections.length > 30 ||
        body.selections.some(
          (s: unknown) =>
            !s ||
            typeof s !== 'object' ||
            !Number.isSafeInteger((s as { id: number }).id) ||
            !Array.isArray((s as { indices: unknown }).indices),
        ) ||
        new Set(body.selections.map((s: { id: number }) => s.id)).size !== body.selections.length
      )
        throw new Error('Choose between 1 and 30 different subjects.')
      bundles = await catalogBundles(selection.jurisdiction, selection.grade, body.selections)
    }
    const {
      data: { user },
    } = await c.db.auth.getUser()
    const admin = createAdminClient()
    const { data, error } = await admin.rpc('import_school_curriculum', {
      p_actor: user!.id,
      p_school: c.schoolId,
      p_bundles: bundles,
    })
    if (error)
      return NextResponse.json(
        {
          error:
            'The curriculum could not be saved. Nothing was partially imported. Please try again.',
        },
        { status: 503 },
      )
    if (!Array.isArray(data))
      return NextResponse.json(
        { error: 'Curriculum was saved, but the class assignment could not be prepared.' },
        { status: 503 },
      )
    const assignments = mergeClassAssignments(
      targetClass.assignments,
      data as { id: string; subject_id: string }[],
    )
    const { data: assignedClass, error: assignmentError } = await c.db
      .from('school_classes')
      .update({ assignments })
      .eq('id', targetClass.id)
      .eq('school_id', c.schoolId)
      .eq('version', targetClass.version)
      .select('id,name,grouping,grade_notes,archived,student_ids,guide_ids,assignments,version,updated_at')
      .maybeSingle()
    if (assignmentError)
      return NextResponse.json(
        {
          error: 'Curriculum was saved, but could not be assigned to the class. Try again.',
        },
        { status: 503 },
      )
    if (!assignedClass)
      return NextResponse.json(
        {
          error: 'This class changed while you were choosing curriculum. Try again.',
        },
        { status: 409 },
      )
    const { data: subjects, error: subjectError } = await c.db
      .from('curriculum_subjects')
      .select('id,name')
      .eq('school_id', c.schoolId)
      .order('name')
    if (subjectError)
      return NextResponse.json(
        { error: 'Curriculum saved. Refresh the page to see your subjects.' },
        { status: 503 },
      )
    return NextResponse.json({
      plans: data,
      subjects,
      ready: bundles.reduce((n, b) => n + Number(b.provenance.ready_lessons || 0), 0),
      topics: bundles.reduce((n, b) => n + b.plan.units.length, 0),
      assignedClass,
    })
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : 'Check your curriculum selection.',
      },
      { status: 400 },
    )
  }
}
