import {test} from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {loadTypescript,fakeDatabase} from './helpers/load-typescript.mjs'
const root=process.cwd(),load=(file,deps={})=>loadTypescript(path.join(root,file),deps)
const curriculum=load('src/lib/curriculum.ts'),workflow=load('src/lib/learning-workflow.ts',{'./curriculum':curriculum})
const id=n=>`${String(n).padStart(8,'0')}-1111-4111-8111-111111111111`
const activity={id:id(1),plan_id:id(2),title:'Plant journal',instructions:'Observe a seed',goals:['Explain germination'],materials:'Pot',resources:[],source_snapshot:{notes:'LEGACY PRIVATE'},unit_index:0,unit_title:'Seeds',archived:false,version:1}
const session=(n,school,cls,students)=>({id:id(n),school_id:school,class_id:cls,student_ids:students,guide_ids:[id(3)],activity_snapshot:activity,adaptations:{[id(4)]:'PRIVATE ADAPTATION'},private_notes:'PRIVATE PREPARATION',starts_at:'2026-10-09T13:00:00Z',ends_at:'2026-10-09T14:00:00Z',timezone:'America/Toronto',status:'planned',version:1})
const record=(n,sessionId,student,school)=>({id:id(n),school_id:school,session_id:sessionId,student_id:student,attendance:'present',completion:'completed',understanding:'emerging',goal_refs:['Explain germination'],private_note:'PRIVATE OBSERVATION',family_update:'UNPUBLISHED FAMILY DRAFT',student_feedback:'Try explaining the seed needs.',version:1})
function setup(role){const school=id(10),other=id(11),cls=id(12),otherClass=id(13),student=id(4),peer=id(5);const classes=[{id:cls,assignments:[{plan_id:id(2)}]}];const sessions=[session(20,school,cls,[student]),session(21,school,cls,[peer]),session(22,school,otherClass,[peer]),session(23,other,id(14),[id(6)])];const records=sessions.map((s,i)=>record(30+i,s.id,s.student_ids[0],s.school_id));const tables={learning_sessions:sessions,learning_records:records,learning_work:records.map((r,i)=>({id:id(40+i),school_id:r.school_id,session_id:r.session_id,student_id:r.student_id,response:i===0?'MY WORK':'PEER WORK',resources:[],version:1})),family_learning_updates:[{id:id(50),school_id:school,session_id:id(20),student_id:student,title:'Plant journal',body:'SELECTED FAMILY UPDATE',goals:activity.goals,completion:'completed',understanding:'emerging',published_at:'2026-10-09'},{id:id(51),school_id:school,session_id:id(21),student_id:peer,title:'Peer update',body:'PEER FAMILY UPDATE'}],school_classes:classes,students:[{id:student,school_id:school,student_email:'student@example.test',parent_email:'parent@example.test',status:'active'}],curriculum_plans:[],learning_activities:[],staff_members:[],lesson_plans:[],courses:[],learning_files:[],learning_session_history:[]};const db=fakeDatabase(tables);let calls=[];db.rpc=async(name,args)=>{calls.push({name,args});return {data:{id:'saved'},error:null}};const access={db,user:{id:id(60),email:'student@example.test',email_confirmed_at:'yes'},role,schoolIds:[school],classes:role==='operator'?[...classes,{id:otherClass,assignments:[]}]:classes,studentIds:[student],student:role==='student'?{id:student,school_id:school}:null,children:[{id:student,first_name:'Amina',last_name:'Rahman'}]};const deps={'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status||200})}},'@/lib/workflow-access':{workflowAccess:async()=>access,checkResourceFiles:async()=>{}},'@/lib/learning-workflow':workflow,'@/lib/curriculum':curriculum,'@/lib/starter-activities':{STARTER_ACTIVITY_PRESETS:[]},'@/lib/school-week':{getSchoolTimeZone:async()=>'America/Toronto'},'@/lib/school-settings':{DEFAULT_TIME_ZONE:'America/Toronto'},'@/lib/student-workspace-server':load('src/lib/student-workspace-server.ts',{'server-only':{},'@/lib/learning-workflow':workflow,'@/lib/school-week':{getSchoolTimeZone:async()=>'America/Toronto'}})};return {access,db,tables,calls,route:load('src/app/api/learning-workspace/route.ts',deps),deps}}
test('student GET contains only own sessions/work and selected feedback, no teacher or peer data',async()=>{const {route}=setup('student');const result=await route.GET();assert.equal(result.status,200);assert.equal(result.body.sessions.length,1);assert.equal(result.body.work[0].response,'MY WORK');const json=JSON.stringify(result.body);for(const sentinel of ['PRIVATE','UNPUBLISHED','PEER','source_snapshot','guide_ids','student_ids'])assert.ok(!json.includes(sentinel),sentinel);assert.equal(result.body.records[0].student_feedback,'Try explaining the seed needs.')})
test('parent GET contains only their child’s explicit published update',async()=>{const {route}=setup('parent');const result=await route.GET();assert.equal(result.status,200);assert.equal(result.body.updates.length,1);assert.equal(result.body.updates[0].body,'SELECTED FAMILY UPDATE');assert.equal(result.body.sessions,undefined);assert.ok(!JSON.stringify(result.body).includes('PRIVATE'));assert.ok(!JSON.stringify(result.body).includes('PEER'))})
test('teacher GET is limited to assigned classes while operator sees own school',async()=>{assert.equal((await setup('teacher_guide').route.GET()).body.sessions.length,2);assert.equal((await setup('operator').route.GET()).body.sessions.length,3)})
test('parent cannot write observations or publish, and student cannot write teaching records',async()=>{for(const role of ['parent','student']){const {route}=setup(role);assert.equal((await route.POST({json:async()=>({action:'record'})})).status,403);assert.equal((await route.POST({json:async()=>({action:'publish'})})).status,403)}})
test('student submission ignores spoofed actor, school and student IDs',async()=>{const {route,calls,access}=setup('student');const result=await route.POST({json:async()=>({action:'work',session_id:id(20),student_id:id(99),school_id:id(99),actor:id(99),version:0,response:'My journal',resources:[]})});assert.equal(result.status,200);assert.equal(calls[0].args.p_actor,access.user.id);assert.equal(calls[0].args.p_student,id(4));assert.equal(calls[0].args.p_school,id(10))})
test('teacher cannot schedule a foreign class or author a foreign curriculum',async()=>{const {route}=setup('teacher_guide');const draft={action:'session',class_id:id(13),activity_id:id(1),student_ids:[id(4)],guide_ids:[id(3)],starts_at:'2026-10-09T13:00:00Z',ends_at:'2026-10-09T14:00:00Z',timezone:'America/Toronto',status:'planned',adaptations:{},private_notes:'',version:0};assert.equal((await route.POST({json:async()=>draft})).status,403);assert.equal((await route.POST({json:async()=>({action:'activity',...activity,plan_id:id(99)})})).status,403)})
test('known learning goals, bounded text and safe resource references validated',()=>{assert.equal(workflow.validateActivity({...activity}).title,activity.title);for(const url of ['javascript:alert(1)','https://name:secret@example.test'])assert.throws(()=>workflow.resources([{title:'Unsafe',url}]));assert.throws(()=>workflow.validateRecord({attendance:'present',completion:'completed',understanding:'completed',goal_refs:[],private_note:'',student_feedback:'',family_update:''}));assert.throws(()=>workflow.validateSession({class_id:id(12),activity_id:id(1),student_ids:[id(4)],guide_ids:[id(3)],starts_at:'bad',ends_at:'bad',timezone:'America/Toronto',status:'planned',adaptations:{},private_notes:''}))})
test('session validation explains missing and repeated participants',()=>{const draft={class_id:id(12),activity_id:id(1),student_ids:[id(4)],guide_ids:[id(3)],starts_at:'2026-10-09T13:00:00Z',ends_at:'2026-10-09T14:00:00Z',timezone:'America/Toronto',status:'planned',adaptations:{},private_notes:''};assert.throws(()=>workflow.validateSession({...draft,student_ids:[]}),/at least one student/);assert.throws(()=>workflow.validateSession({...draft,guide_ids:[]}),/at least one teacher/);assert.throws(()=>workflow.validateSession({...draft,student_ids:[id(4),id(4)]}),/each student only once/)})
test('timezone conversion handles different browsers, winter/summer and nonexistent DST times',()=>{assert.equal(workflow.zonedIso('2026-10-09T09:00','America/Toronto'),'2026-10-09T13:00:00.000Z');assert.equal(workflow.zonedIso('2026-12-09T09:00','America/Toronto'),'2026-12-09T14:00:00.000Z');assert.throws(()=>workflow.zonedIso('2026-03-08T02:30','America/Toronto'),/clocks change/);assert.equal(workflow.zonedInput('2026-10-09T13:00:00Z','America/Toronto'),'2026-10-09T09:00')})
test('normalizeTimeZone safely converts abbreviations and invalid zones, and prevents zonedIso errors with CST', () => {
  assert.equal(workflow.normalizeTimeZone('CST'), 'America/Chicago')
  assert.equal(workflow.normalizeTimeZone('CDT'), 'America/Chicago')
  assert.equal(workflow.normalizeTimeZone('CT'), 'America/Chicago')
  assert.equal(workflow.normalizeTimeZone('EST'), 'America/New_York')
  assert.equal(workflow.normalizeTimeZone('EDT'), 'America/New_York')
  assert.equal(workflow.normalizeTimeZone('ET'), 'America/New_York')
  assert.equal(workflow.normalizeTimeZone('PST'), 'America/Los_Angeles')
  assert.equal(workflow.normalizeTimeZone('PDT'), 'America/Los_Angeles')
  assert.equal(workflow.normalizeTimeZone('PT'), 'America/Los_Angeles')
  assert.equal(workflow.normalizeTimeZone('MST'), 'America/Denver')
  assert.equal(workflow.normalizeTimeZone('MDT'), 'America/Denver')
  assert.equal(workflow.normalizeTimeZone('MT'), 'America/Denver')
  assert.equal(workflow.normalizeTimeZone('AKST'), 'America/Anchorage')
  assert.equal(workflow.normalizeTimeZone('AKDT'), 'America/Anchorage')
  assert.equal(workflow.normalizeTimeZone('HST'), 'Pacific/Honolulu')
  assert.equal(workflow.normalizeTimeZone('HDT'), 'Pacific/Honolulu')
  assert.equal(workflow.normalizeTimeZone('America/Chicago'), 'America/Chicago')
  assert.equal(workflow.normalizeTimeZone('UTC'), 'UTC')
  assert.equal(workflow.normalizeTimeZone(''), 'America/New_York')
  assert.equal(workflow.normalizeTimeZone(null), 'America/New_York')
  assert.equal(workflow.normalizeTimeZone('invalid-zone'), 'America/New_York')
  assert.doesNotThrow(() => workflow.zonedIso('2026-10-09T09:00', 'CST'))
  assert.doesNotThrow(() => workflow.zonedInput('2026-10-09T13:00:00Z', 'CST'))
})
function fileRoute(role) {
 const state=setup(role)
 state.db.storage={from:()=>({createSignedUrl:async()=>({data:{signedUrl:'https://storage.example.test/authorized'},error:null})})}
 state.tables.learning_files=[{id:id(80),school_id:id(10),uploaded_by:id(90),session_id:null,path:'private/material.pdf',name:'material.pdf'},{id:id(81),school_id:id(10),uploaded_by:id(91),session_id:id(21),path:'private/peer.pdf',name:'peer.pdf'}]
 state.tables.learning_sessions[0].activity_snapshot={...activity,resources:[{title:'Material',file_id:id(80)}]}
 const gb=load('src/lib/gradebook.ts'),gbAccess=load('src/lib/gradebook-access.ts',{'@/lib/gradebook':gb})
 state.tables.gradebook_scores=[]
 const gbServer={listScoresWithEvidenceFile:async(school,fileId)=>state.tables.gradebook_scores.filter(s=>s.school_id===school&&s.evidence.some(e=>e.file_id===fileId))}
 state.route=load('src/app/api/learning-files/[id]/route.ts',{...state.deps,'@/lib/gradebook-access':gbAccess,'@/lib/gradebook-server':gbServer,'next/server':{NextResponse:{json:(body,o={})=>({body,status:o.status||200}),redirect:url=>({status:307,url})}}})
 return state
}
test('private file downloads require own session material; student cannot guess peer work or parents download files',async()=>{
 const student=fileRoute('student')
 assert.equal((await student.route.GET({}, {params:Promise.resolve({id:id(80)})})).status,307)
 assert.equal((await student.route.GET({}, {params:Promise.resolve({id:id(81)})})).status,403)
 const parent=fileRoute('parent')
 assert.equal((await parent.route.GET({}, {params:Promise.resolve({id:id(80)})})).status,403)
})
test('teacher file downloads allow assigned session work but deny files from unassigned sessions',async()=>{
 const teacher=fileRoute('teacher_guide')
 teacher.tables.learning_work[0].resources=[{title:'Learner evidence',file_id:id(81)}]
 assert.equal((await teacher.route.GET({}, {params:Promise.resolve({id:id(81)})})).status,307)
 teacher.tables.learning_work[0].resources=[]
 teacher.tables.learning_work[2].resources=[{title:'Unassigned evidence',file_id:id(81)}]
 assert.equal((await teacher.route.GET({}, {params:Promise.resolve({id:id(81)})})).status,403)
})

test('parents open a file only when it is evidence on their linked child score',async()=>{
 const parent=fileRoute('parent')
 const get=fid=>parent.route.GET({}, {params:Promise.resolve({id:fid})})
 assert.equal((await get(id(81))).status,403)
 parent.tables.gradebook_scores=[{school_id:id(10),student_id:id(4),class_id:id(12),evidence:[{file_id:id(81),title:'Work'}]}]
 assert.equal((await get(id(81))).status,307)
 assert.equal((await get(id(80))).status,403)
 parent.tables.gradebook_scores[0].student_id=id(5)
 assert.equal((await get(id(81))).status,403)
})
test('students and teachers also open evidence files of their own scores only',async()=>{
 const student=fileRoute('student')
 student.tables.learning_files[1].session_id=null
 student.tables.gradebook_scores=[{school_id:id(10),student_id:id(5),class_id:id(12),evidence:[{file_id:id(81)}]}]
 assert.equal((await student.route.GET({}, {params:Promise.resolve({id:id(81)})})).status,403)
 student.tables.gradebook_scores[0].student_id=id(4)
 assert.equal((await student.route.GET({}, {params:Promise.resolve({id:id(81)})})).status,307)
})
