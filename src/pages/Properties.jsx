import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  Building2,
  Edit3,
  Eye,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import Badge from '../components/common/Badge'
import EmptyState from '../components/common/EmptyState'
import LoadingState from '../components/common/LoadingState'
import Modal from '../components/common/Modal'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import {
  archiveProperty,
  createProperty,
  getPropertyTransactions,
  listProperties,
  updateProperty,
  uploadPropertyImage,
} from '../services/propertyService'
import { listStaffProfiles } from '../services/staffService'
import { PROPERTY_STATUSES, PROPERTY_TYPES } from '../utils/constants'
import { formatCurrency } from '../utils/currency'
import { formatDate } from '../utils/date'

const EMPTY_PROPERTY = {
  property_reference: '',
  title: '',
  property_type: 'Residential',
  location: '',
  description: '',
  price: '',
  status: 'Available',
  owner_contact_name: '',
  owner_contact_phone: '',
  owner_contact_email: '',
  assigned_staff_id: '',
  images: [],
  notes: '',
}

export default function Properties() {
  const { isAdminOrOwner } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const currency = company.currency || 'GHS'

  const [properties, setProperties] = useState([])
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [locationFilter, setLocationFilter] = useState('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_PROPERTY)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [saving, setSaving] = useState(false)

  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedProperty, setSelectedProperty] = useState(null)
  const [propTxns, setPropTxns] = useState([])
  const [detailLoading, setDetailLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [propsData, staffData] = await Promise.all([listProperties(), listStaffProfiles()])
      setProperties(propsData)
      setStaff(staffData.filter((s) => s.status === 'active'))
    } catch (err) {
      toast.error(err.message || 'Could not load properties.')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const locations = useMemo(() => {
    const set = new Set(properties.map((p) => p.location).filter(Boolean))
    return Array.from(set).sort()
  }, [properties])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return properties.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (locationFilter !== 'all' && p.location !== locationFilter) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.property_reference.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.property_type.toLowerCase().includes(q)
      )
    })
  }, [properties, search, statusFilter, locationFilter])

  const openNew = () => {
    setEditing(null)
    setForm(EMPTY_PROPERTY)
    setFormOpen(true)
  }

  const openEdit = (prop) => {
    setEditing(prop)
    setForm({
      property_reference: prop.property_reference || '',
      title: prop.title || '',
      property_type: prop.property_type || 'Residential',
      location: prop.location || '',
      description: prop.description || '',
      price: String(prop.price ?? ''),
      status: prop.status || 'Available',
      owner_contact_name: prop.owner_contact_name || '',
      owner_contact_phone: prop.owner_contact_phone || '',
      owner_contact_email: prop.owner_contact_email || '',
      assigned_staff_id: prop.assigned_staff_id || '',
      images: Array.isArray(prop.images) ? prop.images : [],
      notes: prop.notes || '',
    })
    setFormOpen(true)
  }

  const openDetail = async (prop) => {
    setSelectedProperty(prop)
    setDetailOpen(true)
    setDetailLoading(true)
    try {
      const txns = await getPropertyTransactions(prop.id)
      setPropTxns(txns)
    } catch (err) {
      toast.error(err.message || 'Could not load property history.')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setUploadingImg(true)
    try {
      const uploaded = []
      for (const f of files) {
        const img = await uploadPropertyImage(f)
        uploaded.push(img)
      }
      setForm((prev) => ({ ...prev, images: [...prev.images, ...uploaded] }))
      toast.success(`${uploaded.length} property image(s) uploaded.`)
    } catch (err) {
      toast.error(err.message || 'Could not upload image.')
    } finally {
      setUploadingImg(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.location.trim()) {
      toast.error('Property title and location are required.')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await updateProperty(editing.id, form)
        toast.success('Property updated.')
      } else {
        await createProperty(form)
        toast.success('Property added to BrillaAgency portfolio.')
      }
      setFormOpen(false)
      await load()
    } catch (err) {
      toast.error(err.message || 'Failed to save property.')
    } finally {
      setSaving(false)
    }
  }

  const handleArchive = async (prop) => {
    if (!window.confirm(`Archive property "${prop.title}" (${prop.property_reference})?`)) return
    try {
      await archiveProperty(prop.id, prop.title, true)
      toast.success('Property archived.')
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not archive property.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Property Portfolio</h1>
          <p className="text-xs text-slate-500">
            {isAdminOrOwner
              ? 'Manage listings, pricing, property media, and transaction assignments'
              : 'Properties assigned to you or linked to your transactions'}
          </p>
        </div>
        {isAdminOrOwner && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Property
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, reference, or location..."
            className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Locations</option>
          {locations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Statuses</option>
          {PROPERTY_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading properties..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No properties found"
          description={
            isAdminOrOwner
              ? 'Add a residential, commercial, or land listing to link with client transactions.'
              : 'No properties are currently assigned to you.'
          }
          action={
            isAdminOrOwner && (
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Add Property
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((prop) => {
            const cover = Array.isArray(prop.images) && prop.images[0]?.url
            return (
              <div
                key={prop.id}
                className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white"
              >
                <div className="relative h-44 bg-slate-100">
                  {cover ? (
                    <img src={cover} alt={prop.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">
                      <Building2 className="h-10 w-10" />
                    </div>
                  )}
                  <div className="absolute left-3 top-3">
                    <span className="rounded bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {prop.property_reference}
                    </span>
                  </div>
                  <div className="absolute right-3 top-3">
                    <Badge value={prop.status} />
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                        {prop.property_type}
                      </p>
                      <h3 className="mt-0.5 text-sm font-bold text-slate-900">{prop.title}</h3>
                    </div>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {prop.location}
                  </p>
                  <p className="mt-3 font-mono text-base font-bold text-slate-900">
                    {formatCurrency(prop.price, currency)}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => openDetail(prop)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details & History
                    </button>
                    {isAdminOrOwner && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(prop)}
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                          title="Edit property"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchive(prop)}
                          className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          title="Archive property"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add / Edit Property Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.property_reference}` : 'Add Property Listing'}
        subtitle="Property reference auto-generates if left blank (e.g. BA-PROP-0001)"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Property Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. 4-Bedroom Detached Villa"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Reference Number (Optional)
              </label>
              <input
                type="text"
                disabled={Boolean(editing)}
                value={form.property_reference}
                onChange={(e) => setForm({ ...form, property_reference: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-slate-900 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Property Type *</label>
              <select
                value={form.property_type}
                onChange={(e) => setForm({ ...form, property_type: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {PROPERTY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Location *</label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Airport Residential, Accra"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Asking / Rental Price ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="0.00"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Assigned Staff</label>
              <select
                value={form.assigned_staff_id}
                onChange={(e) => setForm({ ...form, assigned_staff_id: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Property Owner / Landlord Name
              </label>
              <input
                type="text"
                value={form.owner_contact_name}
                onChange={(e) => setForm({ ...form, owner_contact_name: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Owner Phone</label>
              <input
                type="tel"
                value={form.owner_contact_phone}
                onChange={(e) => setForm({ ...form, owner_contact_phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Owner Email</label>
              <input
                type="email"
                value={form.owner_contact_email}
                onChange={(e) => setForm({ ...form, owner_contact_email: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Additional Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>

            {/* Property Images */}
            <div className="sm:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Property Images</label>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleImageUpload}
                />
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {uploadingImg ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  Upload Images
                </button>
              </div>
              {form.images.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {form.images.map((img, idx) => (
                    <div key={img.path || idx} className="group relative h-20 overflow-hidden rounded border border-slate-200">
                      <img src={img.url} alt={img.name || 'Property'} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            images: prev.images.filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute right-1 top-1 rounded bg-slate-950/75 p-1 text-white opacity-90 hover:bg-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              {editing ? 'Save Property' : 'Create Property'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Property Details & Transaction History Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={selectedProperty?.title || 'Property Details'}
        subtitle={
          selectedProperty
            ? `${selectedProperty.property_reference} • ${selectedProperty.location}`
            : ''
        }
        size="lg"
      >
        {selectedProperty && (
          <div className="space-y-5">
            {Array.isArray(selectedProperty.images) && selectedProperty.images.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {selectedProperty.images.map((img, i) => (
                  <img
                    key={img.path || i}
                    src={img.url}
                    alt={selectedProperty.title}
                    className="h-32 w-full rounded border border-slate-200 object-cover"
                  />
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Type</p>
                <p className="font-semibold text-slate-900">{selectedProperty.property_type}</p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <Badge value={selectedProperty.status} />
              </div>
              <div>
                <p className="text-slate-500">Price</p>
                <p className="font-mono font-bold text-slate-900">
                  {formatCurrency(selectedProperty.price, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Owner Contact</p>
                <p className="font-medium text-slate-900">
                  {selectedProperty.owner_contact_name || '—'}
                </p>
                {selectedProperty.owner_contact_phone && (
                  <p className="text-[11px] text-slate-500">{selectedProperty.owner_contact_phone}</p>
                )}
              </div>
            </div>

            {selectedProperty.description && (
              <p className="text-xs leading-relaxed text-slate-600">{selectedProperty.description}</p>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Linked Transactions
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDetailOpen(false)
                  navigate(`/transactions?propertyId=${selectedProperty.id}`)
                }}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Create Transaction for Property
              </button>
            </div>

            {detailLoading ? (
              <LoadingState label="Loading property transactions..." />
            ) : propTxns.length === 0 ? (
              <p className="text-xs text-slate-400">No transactions linked to this property yet.</p>
            ) : (
              <div className="overflow-x-auto rounded border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Reference</th>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-right">Agreed</th>
                      <th className="px-3 py-2 text-right">Paid</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {propTxns.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 font-mono font-medium">{t.transaction_reference}</td>
                        <td className="px-3 py-2">{t.client?.full_name || '—'}</td>
                        <td className="px-3 py-2">{formatDate(t.transaction_date)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatCurrency(t.total_amount, currency)}</td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-700">
                          {formatCurrency(t.amount_paid, currency)}
                        </td>
                        <td className="px-3 py-2">
                          <Badge value={t.payment_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
