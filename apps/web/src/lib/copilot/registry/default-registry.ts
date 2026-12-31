import { createRegistry, type CopilotRegistry } from './registry'
import { draftInvoicesTool } from './tools/draft-invoices'
import { quickEnrollTool } from './tools/quick-enroll'
import { draftFormTemplateTool } from './tools/draft-form-template'
import { setupSchoolSuiteTool } from './tools/setup-school-suite'
import { summarizePayrollHoursTool } from './tools/summarize-payroll-hours'
import { queryStateTool } from './tools/query-state'
import { missingFormsTool } from './tools/missing-forms'
import { generateImageTool } from './tools/generate-image'
import { findStudentOrFamilyTool } from './tools/find-student-or-family'
import { listClassesTool } from './tools/list-classes'
import { listStaffTool } from './tools/list-staff'
import { createClassTool } from './tools/create-class'
import { addStudentsToClassTool } from './tools/add-students-to-class'
import { addChildToFamilyTool } from './tools/add-child-to-family'
import { getChildReportTool } from './tools/get-child-report'

/** The production tool set: six write tools (confirmed via the execute route) and seven read tools. */
export function createDefaultRegistry(): CopilotRegistry {
  return createRegistry([
    draftInvoicesTool,
    quickEnrollTool,
    draftFormTemplateTool,
    setupSchoolSuiteTool,
    summarizePayrollHoursTool,
    queryStateTool,
    missingFormsTool,
    generateImageTool,
    findStudentOrFamilyTool,
    listClassesTool,
    listStaffTool,
    createClassTool,
    addStudentsToClassTool,
    addChildToFamilyTool,
    getChildReportTool,
  ])
}
