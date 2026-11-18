import { createRegistry, type CopilotRegistry } from './registry'
import { draftInvoicesTool } from './tools/draft-invoices'
import { quickEnrollTool } from './tools/quick-enroll'
import { scheduleSessionTool } from './tools/schedule-session'
import { setupCurriculumTool } from './tools/setup-curriculum'
import { draftFormTemplateTool } from './tools/draft-form-template'
import { setupSchoolSuiteTool } from './tools/setup-school-suite'
import { summarizePayrollHoursTool } from './tools/summarize-payroll-hours'
import { queryStateTool } from './tools/query-state'
import { missingFormsTool } from './tools/missing-forms'
import { generateImageTool } from './tools/generate-image'

/** The production tool set: six write tools (confirmed via the execute route) and four read tools. */
export function createDefaultRegistry(): CopilotRegistry {
  return createRegistry([
    draftInvoicesTool,
    quickEnrollTool,
    scheduleSessionTool,
    setupCurriculumTool,
    draftFormTemplateTool,
    setupSchoolSuiteTool,
    summarizePayrollHoursTool,
    queryStateTool,
    missingFormsTool,
    generateImageTool,
  ])
}
