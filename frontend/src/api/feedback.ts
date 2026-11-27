import { api } from './client'

/**
 * One lesson topic the calling student may rate (GET /feedback/topics): what
 * was taught, when, in which subject — and whether this student already
 * left their (single allowed) opinion for it.
 */
export interface FeedbackTopic {
  id: number
  topic: string
  lesson_date: string
  subject_name: string
  already_rated: boolean
}

/**
 * One anonymous opinion as the teacher's view returns it (GET
 * /feedback/teaching): content, topic and dates only — the API response
 * deliberately carries no author fields, so nobody can be identified.
 */
export interface TeacherFeedback {
  id: number
  content: string
  topic: string
  lesson_date: string
  subject_name: string
  created_at: string
}

/**
 * One stored opinion as POST /feedback returns it: content and date only —
 * the response shape itself guarantees no author data ever leaves.
 */
export interface FeedbackPublic {
  id: number
  content: string
  created_at: string
}

/** Body of POST /feedback — one anonymous comment for one lesson topic. */
export type FeedbackPayload = {
  topic_id: number
  content: string
}

/** GET /feedback/topics — the calling student's rateable lesson topics. */
export async function fetchFeedbackTopics(): Promise<FeedbackTopic[]> {
  const response = await api.get<FeedbackTopic[]>('/feedback/topics')
  return response.data
}

/** GET /feedback/teaching — anonymous feedback on the calling teacher's lessons. */
export async function fetchTeacherFeedback(): Promise<TeacherFeedback[]> {
  const response = await api.get<TeacherFeedback[]>('/feedback/teaching')
  return response.data
}

/** POST /feedback — leave the student's anonymous opinion for one topic (409 if already rated). */
export async function sendFeedback(payload: FeedbackPayload): Promise<FeedbackPublic> {
  const response = await api.post<FeedbackPublic>('/feedback', payload)
  return response.data
}