export const ROLES = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  STAFF: 'STAFF',
}

export const PROPERTY_TYPES = [
  'Residential',
  'Commercial',
  'Land',
  'Apartment',
  'Office space',
  'Shop',
  'Warehouse',
  'Other',
]

export const PROPERTY_STATUSES = [
  'Available',
  'Reserved',
  'Occupied',
  'Sold',
  'Rented',
  'Under maintenance',
]

export const TRANSACTION_TYPES = [
  'Property Sale',
  'Property Rental',
  'Property Lease',
  'Land Sale',
  'Property Deposit',
  'Other',
]

export const PAYMENT_METHODS = [
  'Cash',
  'Mobile Money',
  'Bank Transfer',
  'Cheque',
  'Other',
]

export const PAYMENT_STATUSES = [
  'Unpaid',
  'Partially Paid',
  'Fully Paid',
  'Overdue',
]

export const TRANSACTION_STATUSES = [
  'Pending',
  'Active',
  'Completed',
  'Cancelled',
]

export const ID_TYPES = [
  'Ghana Card',
  'Passport',
  'Driver License',
  'Voter ID',
  'Other',
]

export const DATE_RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'Last 3 Months' },
  { value: 'year', label: 'This Year' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
]

export const STATUS_BADGE_MAP = {
  'Fully Paid': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  issued: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Partially Paid': 'bg-amber-50 text-amber-800 border-amber-200',
  Active: 'bg-sky-50 text-sky-700 border-sky-200',
  Reserved: 'bg-amber-50 text-amber-800 border-amber-200',
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  invited: 'bg-amber-50 text-amber-800 border-amber-200',
  Occupied: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Sold: 'bg-slate-100 text-slate-800 border-slate-300',
  Rented: 'bg-sky-50 text-sky-700 border-sky-200',
  'Under maintenance': 'bg-orange-50 text-orange-700 border-orange-200',
  Unpaid: 'bg-slate-100 text-slate-700 border-slate-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  reversed: 'bg-rose-50 text-rose-700 border-rose-200',
  voided: 'bg-rose-50 text-rose-700 border-rose-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
}
