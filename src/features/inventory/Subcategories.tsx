import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button, Field, GridTable, WorkflowPage } from '../../components/ui'
import { active, uid, type Row } from '../../lib/db'
import { commit, type Session } from '../sales/transactions'
import { categorySubcategories } from './catalog'

export function Subcategories({
  categories,
  session,
}: {
  categories: Row[]
  session: Session
}) {
  const [parent, setParent] = useState('')
  const [editor, setEditor] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const category = categories.find((c) => c.id === parent) || categories[0]
  if (!category) return null
  const items = categorySubcategories(category)
  const editing = items.find((s) => s.id === editor)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!category || !session.owner || saving) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    setSaving(true)
    try {
      if (!name) throw Error('Enter a subcategory name.')
      await commit(session, (rows) => {
        const current = active(rows, 'category').find(
          (c) => c.id === category.id,
        )
        if (!current) throw Error('This category is unavailable.')
        const subcategories = categorySubcategories(current)
        if (
          subcategories.some(
            (s) =>
              s.id !== editor && s.name.toLowerCase() === name.toLowerCase(),
          )
        )
          throw Error('This subcategory already exists.')
        const next = {
          id: editor || uid(),
          name,
          inactive: form.has('inactive'),
        }
        return {
          changes: [
            {
              id: current.id,
              kind: 'category',
              data: {
                ...current.data,
                subcategories: editor
                  ? subcategories.map((s) => (s.id === editor ? next : s))
                  : [...subcategories, next],
              },
            },
          ],
          result: null,
        }
      })
      toast.success('Subcategory saved')
      setEditor(null)
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <h3>Subcategories</h3>
      <div className="toolbar">
        <select
          aria-label="Subcategory parent"
          value={category.id}
          onChange={(e) => setParent(e.target.value)}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.data.name}
            </option>
          ))}
        </select>
        <Button onClick={() => setEditor('')}>Add subcategory</Button>
      </div>
      <GridTable
        head={['Subcategory', 'Status', 'Actions']}
        body={items.map((item) => [
          item.name,
          item.inactive ? 'Inactive' : 'Active',
          <Button onClick={() => setEditor(item.id)}>Edit {item.name}</Button>,
        ])}
      />
      {editor !== null && (
        <WorkflowPage
          title={editing ? 'Edit subcategory' : 'Add subcategory'}
          close={() => setEditor(null)}
        >
          <form onSubmit={save}>
            <Field label="Name">
              <input name="name" required defaultValue={editing?.name} />
            </Field>
            <label className="check">
              <input
                name="inactive"
                type="checkbox"
                defaultChecked={editing?.inactive}
              />{' '}
              Inactive
            </label>
            <button className="primary" disabled={saving}>
              Save subcategory
            </button>
          </form>
        </WorkflowPage>
      )}
    </>
  )
}
