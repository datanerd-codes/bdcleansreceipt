import { useEffect, useRef, useState } from 'react'
import { Building2, ImagePlus, LoaderCircle, PenTool, Save } from 'lucide-react'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { updateCompanySettings, uploadBrandingAsset } from '../services/settingsService'

export default function Settings() {
  const { company, setCompany, refreshCompany } = useCompany()
  const toast = useToast()

  const logoInputRef = useRef(null)
  const sigInputRef = useRef(null)

  const [form, setForm] = useState(company)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingSig, setUploadingSig] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setForm(company)
  }, [company])

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a valid PNG, JPG, WebP, or SVG logo file.')
      return
    }
    setUploadingLogo(true)
    try {
      const publicUrl = await uploadBrandingAsset('logo', file)
      const next = { ...form, logo_url: publicUrl }
      setForm(next)
      const saved = await updateCompanySettings(form.id, next)
      setCompany(saved)
      toast.success('Company logo updated and applied as the automatic receipt watermark.')
    } catch (err) {
      toast.error(err.message || 'Could not upload company logo.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSignatureUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a valid image file for the signature.')
      return
    }
    setUploadingSig(true)
    try {
      const publicUrl = await uploadBrandingAsset('signature', file)
      const next = { ...form, signature_url: publicUrl }
      setForm(next)
      const saved = await updateCompanySettings(form.id, next)
      setCompany(saved)
      toast.success('Authorised signature uploaded.')
    } catch (err) {
      toast.error(err.message || 'Could not upload signature.')
    } finally {
      setUploadingSig(false)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const saved = await updateCompanySettings(form.id, form)
      setCompany(saved)
      await refreshCompany()
      toast.success('BrillaAgency company settings saved.')
    } catch (err) {
      toast.error(err.message || 'Could not save company settings.')
    } finally {
      setSaving(false)
    }
  }

  const activeLogo = form.logo_url || '/brand/brilla-logo.jpg'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Company & Receipt Settings</h1>
        <p className="text-xs text-slate-500">
          Configure BrillaAgency contact details, currency, and automatic logo watermarking
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Company Branding & Watermark */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-slate-500" />
              Company Logo & Automatic Watermark
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Any logo you upload here is automatically rendered in the application header, on
              every official receipt, and as a translucent centered watermark on receipts & PDFs.
            </p>

            <div className="mt-4 flex items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
                <img
                  src={activeLogo}
                  alt="Company logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="space-y-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {uploadingLogo ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  {form.logo_url ? 'Change Company Logo' : 'Upload Company Logo'}
                </button>
                <p className="text-[11px] text-slate-400">PNG, SVG, or JPG (transparent background recommended)</p>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-700">Receipt Watermark Opacity</label>
                <span className="font-mono text-slate-600">
                  {Math.round(Number(form.watermark_opacity ?? 0.08) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.03"
                max="0.25"
                step="0.01"
                value={form.watermark_opacity ?? 0.08}
                onChange={(e) => setForm({ ...form, watermark_opacity: Number(e.target.value) })}
                className="mt-2 w-full accent-slate-900"
              />
            </div>

            {/* Mini Live Watermark Preview */}
            <div className="relative mt-4 flex h-32 items-center justify-center overflow-hidden rounded-md border border-dashed border-slate-300 bg-white">
              <img
                src={activeLogo}
                alt=""
                style={{ opacity: Number(form.watermark_opacity ?? 0.08) }}
                className="h-24 w-24 object-contain mix-blend-multiply"
              />
              <span className="relative z-10 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                Receipt Watermark Preview
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <PenTool className="h-4 w-4 text-slate-500" />
              Authorised Receipt Signature
            </h2>
            <div className="mt-3 flex items-center gap-4">
              <div className="flex h-14 w-28 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50 p-1">
                {form.signature_url ? (
                  <img src={form.signature_url} alt="Signature" className="max-h-full object-contain" />
                ) : (
                  <span className="text-[11px] text-slate-400">No signature</span>
                )}
              </div>
              <div>
                <input
                  ref={sigInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={handleSignatureUpload}
                />
                <button
                  type="button"
                  disabled={uploadingSig}
                  onClick={() => sigInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {uploadingSig && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                  {form.signature_url ? 'Change Signature' : 'Upload Signature'}
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Signatory Name</label>
                <input
                  type="text"
                  value={form.signatory_name || ''}
                  onChange={(e) => setForm({ ...form, signatory_name: e.target.value })}
                  placeholder="e.g. Managing Director"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Signatory Title</label>
                <input
                  type="text"
                  value={form.signatory_title || ''}
                  onChange={(e) => setForm({ ...form, signatory_title: e.target.value })}
                  placeholder="Managing Director"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Company Profile & Financial Settings */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">Company Information</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Company Name *</label>
                <input
                  type="text"
                  required
                  value={form.company_name || ''}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Registration Number
                </label>
                <input
                  type="text"
                  value={form.registration_number || ''}
                  onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
                  placeholder="e.g. CS123456789"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number</label>
                <input
                  type="tel"
                  value={form.phone || ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Website</label>
                <input
                  type="text"
                  value={form.website || ''}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Default Currency</label>
                <select
                  value={form.currency || 'GHS'}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="GHS">GHS — Ghana Cedis (GH₵)</option>
                  <option value="USD">USD — US Dollar ($)</option>
                  <option value="EUR">EUR — Euro (€)</option>
                  <option value="GBP">GBP — British Pound (£)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Company Address</label>
                <input
                  type="text"
                  value={form.address || ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Primary Brand Colour</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.brand_color || '#0A2E57'}
                    onChange={(e) => setForm({ ...form, brand_color: e.target.value })}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    value={form.brand_color || '#0A2E57'}
                    onChange={(e) => setForm({ ...form, brand_color: e.target.value })}
                    className="flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Accent Colour</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.accent_color || '#AF6F1F'}
                    onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    value={form.accent_color || '#AF6F1F'}
                    onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                    className="flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Receipt Footer Message</label>
                <textarea
                  rows={3}
                  value={form.receipt_footer || ''}
                  onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Company Settings
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
