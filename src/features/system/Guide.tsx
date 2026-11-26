import { useState } from 'react'
import { matches } from '../../lib/db'
import { Link } from 'react-router-dom'
import { Empty, Page, Panel, SearchInput } from '../../components/ui'

const sections = [
  {
    title: 'Main',
    tabs: [
      [
        'Dashboard',
        '/',
        'Choose a date range. Review sales, cash, credit and profit, then open an invoice or use Reorder beside a stock alert. In Top customers by amount due, choose a weekday or use Custom date to see amounts due from that day. Select All to return to outstanding balances across all dates.',
      ],
      [
        'New sale',
        '/sale',
        'Press F2, search by name or SR, and press Enter to add a result. Set the unit and quantity, choose a customer for credit, and enter payment. Use F8 to save or F9 to save and print. Use Hold to save the bill for later.',
      ],
      [
        'Sales slips',
        '/slips',
        'Search by product name, SR number, customer name, phone or slip reference. Select Today for day-specific results, or set a date range. Open a document to print, share, return quantities or void it with a reason. Delivery slip prints items and quantities.',
      ],
      [
        'Quotations',
        '/quotes',
        'Choose New quotation and build the bill. Add the customer and save. Open it later and select Convert to sale. Saving a quotation leaves stock and balances alone.',
      ],
    ],
  },
  {
    title: 'Inventory',
    tabs: [
      [
        'Products',
        '/products',
        'Add a product with an SR number, category, base unit, rates and minimum stock. Enter opening stock when creating it. Use the product details to adjust existing stock and look up its movements. Set the conversion factor to the number of base units in one selling unit. For chips stored in kg, Maund has factor 40.',
      ],
      [
        'Stock movements',
        '/movements',
        'Search by material or movement type. Positive quantities add stock and negative quantities remove it. Quantities use each product’s base unit.',
      ],
      [
        'Purchases',
        '/purchases',
        'Select a supplier, add the goods received, select purchase units, and enter the purchase rates, charges and payment. An unpaid amount goes to the supplier account. Purchase register opens posted documents for review or return.',
      ],
      [
        'Suppliers',
        '/suppliers',
        'Add a supplier with contact details and any amount already owed. Open the account to view the ledger and record a supplier payment.',
      ],
      [
        'Update rates',
        '/rates',
        'Select a category, adjust any retail, wholesale, special or purchase rates, and select Save changes. Print rate list includes public selling rates.',
      ],
    ],
  },
  {
    title: 'Money',
    tabs: [
      [
        'Khata and payments',
        '/khata',
        'Select Receivables for customers or Payables for suppliers. Open an account and choose Record payment. Enter the amount and method, then save the receipt. Filter, print or share a ledger statement from the account.',
      ],
      [
        'Customers',
        '/customers',
        'Add the customer’s name, phone, type, opening balance and credit limit. Choose Contractor for wholesale rates. Open the account to see invoices, payments and the ledger.',
      ],
      [
        'Cheques',
        '/cheques',
        'Record a cheque number and due date when entering the payment. In this tab choose Clear once settled or Bounce to reverse the payment on the account.',
      ],
      [
        'Expenses',
        '/expenses',
        'Select Add expense, choose a category and payment method, then enter the amount, date and note. Cash expenses appear in the cash book.',
      ],
      [
        'Cash book',
        '/cash',
        'Select the business date, review the cash timeline, enter the counted cash and save the difference with a note.',
      ],
    ],
  },
  {
    title: 'Insights',
    tabs: [
      [
        'Reports',
        '/reports',
        'Open a report and set its filters. Sales can group by date, material, category, customer or salesman. Use Export Excel or Print / PDF for the displayed results.',
      ],
      [
        'Activity log',
        '/activity',
        'Open an entry to inspect the before and after values alongside the date and device.',
      ],
    ],
  },
  {
    title: 'System',
    tabs: [
      [
        'Settings',
        '/settings',
        'Start with Shop profile and Invoice and printing. Manage categories, expenses, payment methods, bank accounts and stock rules. Set a device PIN under Security. Appearance changes the theme, and Language switches the navigation and reading direction.',
      ],
      [
        'Synchronization',
        '/sync',
        'Check the device and pending changes. An owner with configured Supabase can retry cloud sync here. Download JSON backup to keep a copy, or use Restore file to replace records on this device.',
      ],
    ],
  },
] as const

export function Guide() {
  const [query, setQuery] = useState('')
  const found = sections
    .map((section) => ({
      ...section,
      tabs: section.tabs.filter(([title, , help]) =>
        matches(query, title, help),
      ),
    }))
    .filter((section) => section.tabs.length)
  return (
    <>
      <Page
        title="Shop guide"
        subtitle="Set up your workspace and learn how to use each tab."
      />
      <Panel title="Start here">
        <ol className="guide-start">
          <li>Try a sale in the demo workspace using its sample products.</li>
          <li>
            When you are ready to start fresh, use{' '}
            <strong>Switch workspace</strong> and choose{' '}
            <strong>Open local shop</strong>.
          </li>
          <li>
            Enter your shop profile, add products and opening stock, then add
            customers and suppliers before posting credit transactions.
          </li>
          <li>
            Download a JSON backup regularly when working in a local shop. Cloud
            sync requires a configured Supabase owner workspace.
          </li>
        </ol>
      </Panel>
      <div className="toolbar">
        <SearchInput label="Search guide" value={query} onChange={setQuery} />
      </div>
      {!found.length && <Empty text="No guide topics match your search." />}
      {found.map((section) => (
        <Panel key={section.title} title={section.title}>
          <dl className="guide-list">
            {section.tabs.map(([title, path, help]) => (
              <div key={path}>
                <dt>
                  <Link to={path}>{title}</Link>
                </dt>
                <dd>{help}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      ))}
      <Panel title="Keyboard shortcuts">
        <p>
          <kbd>Ctrl K</kbd> Search workspace · <kbd>F2</kbd> New sale ·{' '}
          <kbd>F4</kbd> Search materials · <kbd>F8</kbd> Save bill ·{' '}
          <kbd>F9</kbd> Save and print
        </p>
      </Panel>
    </>
  )
}
