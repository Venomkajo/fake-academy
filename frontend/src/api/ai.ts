// AI endpoints (README cards S1/W9): the student's grades Q&A and the
// summaries of larger data sets (grade sheet, feedback, message thread).
// Answers are stateless — each panel keeps its result in local state until
// the user navigates away. No decimals cross this boundary, so there is no
// wire/parsed split — plain shapes, thin functions.
import { api } from './client'
import { isAxiosError } from 'axios'
import { apiErrorMessage } from './auth'

/** Response of POST /ai/grades-qa — the model's answer, grounded on the caller's grades. */
export interface AiAnswer {
  answer: string
}

/** Response of the W9 summary endpoints: the model's summary of the on-screen data. */
export interface AiSummary {
  summary: string
}

/** POST /ai/grades-qa — one free-form question about the student's own grades. */
export async function askAboutGrades(question: string): Promise<AiAnswer> {
  const response = await api.post<AiAnswer>('/ai/grades-qa', { question })
  return response.data
}

/** POST /ai/grades-sheet/{id}/summary — summarize the teacher's gradebook of one assignment. */
export async function summarizeGradeSheet(assignmentId: number): Promise<AiSummary> {
  const response = await api.post<AiSummary>(`/ai/grades-sheet/${assignmentId}/summary`)
  return response.data
}

/** POST /ai/feedback/summary — summarize the anonymous feedback on the teacher's lessons. */
export async function summarizeFeedback(): Promise<AiSummary> {
  const response = await api.post<AiSummary>('/ai/feedback/summary')
  return response.data
}

/** POST /ai/messages/{partnerId}/summary — summarize the caller's thread with one user. */
export async function summarizeMessageThread(partnerId: number): Promise<AiSummary> {
  const response = await api.post<AiSummary>(`/ai/messages/${partnerId}/summary`)
  return response.data
}

/** Error message for the AI panels: a 503 (no provider config) stated plainly, everything else as usual. */
export function aiErrorMessage(err: unknown): string {
  if (isAxiosError(err) && err.response?.status === 503) {
    return 'Asystent AI jest teraz niedostępny. Pozostałe funkcje działają normalnie.'
  }
  return apiErrorMessage(err)
}
