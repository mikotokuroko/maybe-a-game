export const FLOWERS = ['moonflower', 'waterlily', 'bellflower', 'starbloom'] as const
export const FLOWER_MESSAGES = [
  'For the next traveller',
  'May the river guide you',
  'A little light for you',
] as const
export const BOARD_CATEGORIES = ['bloom', 'speed', 'combat', 'endings'] as const
export type Flower = (typeof FLOWERS)[number]
export type FlowerMessage = (typeof FLOWER_MESSAGES)[number]
export type BoardCategory = (typeof BOARD_CATEGORIES)[number]
export interface BoardEntry {
  rank: number
  name: string
  avatar: number
  stats: [number, number, number, number]
  result: number
  ending: string
  me: boolean
}
export interface BoardResponse {
  category: BoardCategory
  entries: BoardEntry[]
}
export interface VisitorFlower {
  name: string
  flower: Flower
  message: FlowerMessage | null
  createdAt: number
}
export interface FlowersResponse {
  flowers: VisitorFlower[]
}
export function isBoardCategory(value: unknown): value is BoardCategory {
  return typeof value === 'string' && (BOARD_CATEGORIES as readonly string[]).includes(value)
}
export function isFlower(value: unknown): value is Flower {
  return typeof value === 'string' && (FLOWERS as readonly string[]).includes(value)
}
export function isFlowerMessage(value: unknown): value is FlowerMessage {
  return typeof value === 'string' && (FLOWER_MESSAGES as readonly string[]).includes(value)
}
