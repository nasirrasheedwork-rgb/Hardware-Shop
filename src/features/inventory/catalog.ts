import type { Row } from '../../lib/db'
export interface Subcategory {
  id: string
  name: string
  inactive?: boolean
}
const defaults: Record<string, string[]> = {
  Cement: ['OPC grey', 'SRC', 'White cement'],
  Plastic: ['Sheet', 'Pipe', 'Bags'],
  Chips: ['No. 0', 'No. 1', 'No. 2', 'No. 3', 'No. 4'],
  Powder: ['Marble powder', 'Chalk powder', 'POP / gypsum', 'Putty'],
  Color: [
    'Red oxide',
    'Yellow oxide',
    'Black oxide',
    'Green oxide',
    'Brown oxide',
    'Blue oxide',
  ],
}
export function categorySubcategories(category?: Row): Subcategory[] {
  if (!category) return []
  return (
    category.data.subcategories ??
    (defaults[category.data.name || ''] || []).map((name, i) => ({
      id: 'default-' + i,
      name,
    }))
  )
}
export function subcategoryName(product: Row, categories: Row[]) {
  const category = categories.find((c) => c.id === product.data.category)
  return (
    categorySubcategories(category).find(
      (s) => s.id === product.data.subcategoryId,
    )?.name || product.data.subcategory
  )
}
