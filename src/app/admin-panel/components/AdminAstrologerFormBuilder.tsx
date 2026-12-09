'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FileText,
  Layers,
  ListChecks,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AppScreensCmsConfig,
  ApplyFormFieldConfig,
  ApplyFormFieldType,
  ApplyFormSectionConfig,
} from '@/lib/appScreensCmsConfig';

type ApplyCmsValue = AppScreensCmsConfig['astrologerApply'];

const FIELD_TYPES: Array<{ value: ApplyFormFieldType; label: string }> = [
  { value: 'text', label: 'Short Text' },
  { value: 'textarea', label: 'Long Text / Paragraph' },
  { value: 'email', label: 'Email Address' },
  { value: 'phone', label: 'Calling Phone (+Code)' },
  { value: 'whatsapp', label: 'WhatsApp Number (+Same Toggle)' },
  { value: 'number', label: 'Number' },
  { value: 'select', label: 'Single Select Dropdown' },
  { value: 'multiselect', label: 'Multi-Select Checkboxes' },
  { value: 'file', label: 'File / Photo Upload' },
  { value: 'aadhaar_kyc', label: 'Aadhaar KYC Block' },
  { value: 'pan_kyc', label: 'PAN KYC Block' },
  { value: 'supporting_docs', label: 'Certificates Repeater' },
];

const OPTIONS_SOURCES: Array<{ value: NonNullable<ApplyFormFieldConfig['optionsSource']>; label: string }> = [
  { value: 'custom', label: 'Custom Options List (Below)' },
  { value: 'specialisations', label: 'Specialisations Master List' },
  { value: 'remedies_api', label: 'Ashtadigbandhana 8 Remedies (Live API)' },
  { value: 'strongestAreas', label: 'Strongest Areas Fallback List' },
  { value: 'languages', label: 'Consultation Languages List' },
];

const SECTION_ICONS = ['user', 'shield', 'compass', 'graduation', 'sparkles', 'award'];

export default function AdminAstrologerFormBuilder({
  value,
  onChange,
  searchTerm = '',
}: {
  value: ApplyCmsValue;
  onChange: (next: ApplyCmsValue) => void;
  searchTerm?: string;
}) {
  const [subTab, setSubTab] = useState<'sections' | 'texts' | 'lists'>('sections');

  const sections: ApplyFormSectionConfig[] = Array.isArray(value?.formSections) ? value.formSections : [];
  const texts = value?.texts || ({} as ApplyCmsValue['texts']);

  const q = searchTerm.trim().toLowerCase();

  const updateSections = (nextSections: ApplyFormSectionConfig[]) => {
    onChange({ ...value, formSections: nextSections });
  };

  const moveItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return arr;
    const copy = [...arr];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    return copy;
  };

  const handleAddSection = () => {
    const slug = `section_${Date.now().toString(36)}`;
    const next: ApplyFormSectionConfig = {
      id: slug,
      title: 'New Custom Section',
      subtitle: 'Fill in the details below',
      icon: 'sparkles',
      enabled: true,
      fields: [],
    };
    updateSections([...sections, next]);
  };

  const handleAddField = (sectionIdx: number) => {
    const slug = `custom_${Date.now().toString(36)}`;
    const newField: ApplyFormFieldConfig = {
      id: slug,
      label: 'New Field Label',
      placeholder: 'Enter details...',
      type: 'text',
      required: false,
      enabled: true,
    };
    const next = sections.map((sec, i) =>
      i === sectionIdx ? { ...sec, fields: [...(sec.fields || []), newField] } : sec
    );
    updateSections(next);
  };

  const updateField = (sectionIdx: number, fieldIdx: number, patch: Partial<ApplyFormFieldConfig>) => {
    const next = sections.map((sec, i) => {
      if (i !== sectionIdx) return sec;
      return {
        ...sec,
        fields: sec.fields.map((f, j) => (j === fieldIdx ? { ...f, ...patch } : f)),
      };
    });
    updateSections(next);
  };

  const renderStringArrayEditor = (title: string, items: string[], onUpdate: (next: string[]) => void) => (
    <div className="p-4 rounded-2xl bg-background border border-border space-y-2.5">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-foreground">{title}</h4>
        <button
          type="button"
          onClick={() => onUpdate([...(items || []), ''])}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/15 text-accent text-[11px] font-bold hover:bg-accent/25 cursor-pointer"
        >
          <Plus size={12} /> Add Option
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(items || []).map((item, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <input
              type="text"
              value={item}
              onChange={(e) => {
                const copy = [...items];
                copy[idx] = e.target.value;
                onUpdate(copy);
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <button
              type="button"
              onClick={() => onUpdate(items.filter((_, i) => i !== idx))}
              className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
              title="Delete option"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-muted/50 border border-border">
        <button
          type="button"
          onClick={() => setSubTab('sections')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subTab === 'sections'
              ? 'bg-accent text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Layers size={14} /> Sections &amp; Fields ({sections.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('texts')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subTab === 'texts'
              ? 'bg-accent text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <FileText size={14} /> All Page Texts &amp; Confirmation
        </button>
        <button
          type="button"
          onClick={() => setSubTab('lists')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subTab === 'lists'
              ? 'bg-accent text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <ListChecks size={14} /> Dropdown Lists &amp; Country Codes
        </button>
      </div>

      {/* 1. DYNAMIC SECTIONS & FIELDS BUILDER */}
      {subTab === 'sections' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-foreground">
              <strong className="text-amber-700 dark:text-amber-300">100% Live Form Schema:</strong>{' '}
              Add, delete, reorder, rename, or toggle mandatory/optional on any section or field. Saving syncs to both{' '}
              <strong>Website (/apply)</strong> and <strong>Android / iOS Apps</strong>.
            </div>
            <button
              type="button"
              onClick={handleAddSection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-white text-xs font-bold hover:opacity-90 shrink-0 cursor-pointer shadow-xs"
            >
              <Plus size={14} /> Add Section
            </button>
          </div>

          {sections
            .filter((sec) => !q || JSON.stringify(sec).toLowerCase().includes(q))
            .map((section, sIdx) => {
              const realIdx = sections.findIndex((s) => s.id === section.id);
              return (
                <div
                  key={section.id}
                  className={`rounded-2xl border p-4 space-y-4 transition-all ${
                    section.enabled !== false
                      ? 'bg-background border-border'
                      : 'bg-muted/30 border-border/50 opacity-75'
                  }`}
                >
                  {/* Section Header Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[11px] font-extrabold">
                        Section {realIdx + 1}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">{section.id}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => updateSections(moveItem(sections, realIdx, -1))}
                        disabled={realIdx === 0}
                        className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                        title="Move section up"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSections(moveItem(sections, realIdx, 1))}
                        disabled={realIdx === sections.length - 1}
                        className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                        title="Move section down"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = sections.map((s, i) =>
                            i === realIdx ? { ...s, enabled: s.enabled === false } : s
                          );
                          updateSections(next);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          section.enabled !== false
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'border-border bg-muted text-muted-foreground'
                        }`}
                      >
                        {section.enabled !== false ? <Eye size={12} /> : <EyeOff size={12} />}
                        {section.enabled !== false ? 'Visible' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirm(`Delete entire section "${section.title}" and its fields?`)) return;
                          updateSections(sections.filter((_, i) => i !== realIdx));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] font-bold hover:bg-red-500/20 cursor-pointer"
                      >
                        <Trash2 size={12} /> Delete Section
                      </button>
                    </div>
                  </div>

                  {/* Section Metadata Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">Section Title</label>
                      <input
                        type="text"
                        value={section.title || ''}
                        onChange={(e) => {
                          const next = sections.map((s, i) =>
                            i === realIdx ? { ...s, title: e.target.value } : s
                          );
                          updateSections(next);
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-card border border-border text-xs font-semibold text-foreground"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">Badge Text (Optional)</label>
                      <input
                        type="text"
                        value={section.badgeText || ''}
                        placeholder="e.g. Optional Uploads"
                        onChange={(e) => {
                          const next = sections.map((s, i) =>
                            i === realIdx ? { ...s, badgeText: e.target.value } : s
                          );
                          updateSections(next);
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-card border border-border text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">Icon</label>
                      <select
                        value={section.icon || 'user'}
                        onChange={(e) => {
                          const next = sections.map((s, i) =>
                            i === realIdx ? { ...s, icon: e.target.value } : s
                          );
                          updateSections(next);
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-card border border-border text-xs text-foreground"
                      >
                        {SECTION_ICONS.map((ic) => (
                          <option key={ic} value={ic}>{ic}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[11px] font-bold text-muted-foreground mb-1">Section Subtitle (Optional)</label>
                      <input
                        type="text"
                        value={section.subtitle || ''}
                        onChange={(e) => {
                          const next = sections.map((s, i) =>
                            i === realIdx ? { ...s, subtitle: e.target.value } : s
                          );
                          updateSections(next);
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-card border border-border text-xs text-foreground"
                      />
                    </div>
                  </div>

                  {/* Fields Inside Section */}
                  <div className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                        Fields in Section ({section.fields?.length || 0})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddField(realIdx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/15 hover:bg-accent/25 text-accent text-[11px] font-bold border border-accent/30 cursor-pointer"
                      >
                        <Plus size={12} /> Add Field
                      </button>
                    </div>

                    {(section.fields || []).map((field, fIdx) => (
                      <div
                        key={field.id}
                        className={`p-3 rounded-xl border space-y-2.5 ${
                          field.enabled !== false
                            ? 'bg-muted/30 border-border'
                            : 'bg-muted/10 border-border/50 opacity-70'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-foreground">
                              #{fIdx + 1} {field.label || field.id}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-background border border-border text-muted-foreground">
                              {field.id}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-background border border-border text-[11px] font-bold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(field.required)}
                                onChange={(e) => updateField(realIdx, fIdx, { required: e.target.checked })}
                                className="accent-amber-600"
                              />
                              <span className={field.required ? 'text-red-500' : 'text-muted-foreground'}>
                                {field.required ? 'Mandatory *' : 'Optional'}
                              </span>
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                const next = sections.map((s, i) =>
                                  i === realIdx ? { ...s, fields: moveItem(s.fields, fIdx, -1) } : s
                                );
                                updateSections(next);
                              }}
                              disabled={fIdx === 0}
                              className="p-1 rounded border border-border text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                              title="Move field up"
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = sections.map((s, i) =>
                                  i === realIdx ? { ...s, fields: moveItem(s.fields, fIdx, 1) } : s
                                );
                                updateSections(next);
                              }}
                              disabled={fIdx === section.fields.length - 1}
                              className="p-1 rounded border border-border text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                              title="Move field down"
                            >
                              <ArrowDown size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateField(realIdx, fIdx, { enabled: field.enabled === false })}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                field.enabled !== false
                                  ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                                  : 'border-border text-muted-foreground'
                              }`}
                            >
                              {field.enabled !== false ? 'Shown' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = sections.map((s, i) =>
                                  i === realIdx
                                    ? { ...s, fields: s.fields.filter((_, j) => j !== fIdx) }
                                    : s
                                );
                                updateSections(next);
                              }}
                              className="p-1 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                              title="Delete field"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold text-muted-foreground mb-0.5">Field Label</label>
                            <input
                              type="text"
                              value={field.label || ''}
                              onChange={(e) => updateField(realIdx, fIdx, { label: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-muted-foreground mb-0.5">Input Type</label>
                            <select
                              value={field.type}
                              onChange={(e) =>
                                updateField(realIdx, fIdx, { type: e.target.value as ApplyFormFieldType })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                            >
                              {FIELD_TYPES.map((ft) => (
                                <option key={ft.value} value={ft.value}>
                                  {ft.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-muted-foreground mb-0.5">Placeholder Text</label>
                            <input
                              type="text"
                              value={field.placeholder || ''}
                              onChange={(e) => updateField(realIdx, fIdx, { placeholder: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-muted-foreground mb-0.5">Helper Text</label>
                            <input
                              type="text"
                              value={field.helperText || ''}
                              onChange={(e) => updateField(realIdx, fIdx, { helperText: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-muted-foreground mb-0.5">Badge Tag (Optional)</label>
                            <input
                              type="text"
                              value={field.badgeText || ''}
                              onChange={(e) => updateField(realIdx, fIdx, { badgeText: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                            />
                          </div>

                          {(field.type === 'select' || field.type === 'multiselect') && (
                            <div>
                              <label className="block text-[10px] font-bold text-muted-foreground mb-0.5">Options Source</label>
                              <select
                                value={field.optionsSource || 'custom'}
                                onChange={(e) =>
                                  updateField(realIdx, fIdx, {
                                    optionsSource: e.target.value as ApplyFormFieldConfig['optionsSource'],
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                              >
                                {OPTIONS_SOURCES.map((os) => (
                                  <option key={os.value} value={os.value}>
                                    {os.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>

                        {(field.type === 'select' || field.type === 'multiselect') &&
                          (!field.optionsSource || field.optionsSource === 'custom') && (
                            <div className="pt-1">
                              <label className="block text-[10px] font-bold text-muted-foreground mb-1">
                                Dropdown Options (comma-separated)
                              </label>
                              <input
                                type="text"
                                value={(field.options || []).join(', ')}
                                placeholder="Option 1, Option 2, Option 3"
                                onChange={(e) =>
                                  updateField(realIdx, fIdx, {
                                    options: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                              />
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* 2. ALL PAGE TEXTS & CONFIRMATION */}
      {subTab === 'texts' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-background border border-border space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent flex items-center gap-1.5">
              <Sparkles size={14} /> Top Banner, Header &amp; Submit CTA
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: 'App / Web Portal Header Title', val: value.appBarTitle, key: 'appBarTitle', top: true },
                { label: 'Header Subtitle', val: value.heroSubtitle, key: 'heroSubtitle', top: true },
                { label: 'Submit Button Label', val: value.submitButtonLabel, key: 'submitButtonLabel', top: true },
                { label: 'Submitting Progress Label', val: texts.submittingButtonLabel, key: 'submittingButtonLabel' },
                { label: 'Onboarding Banner Title', val: texts.bannerTitle, key: 'bannerTitle' },
                { label: 'Onboarding Banner Subtitle', val: texts.bannerSubtitle, key: 'bannerSubtitle' },
                { label: 'Portal Welcome Badge', val: texts.portalBadge, key: 'portalBadge' },
                { label: 'Portal Card Title', val: texts.portalTitle, key: 'portalTitle' },
                { label: 'Portal Card Subtitle', val: texts.portalSubtitle, key: 'portalSubtitle' },
                { label: 'Language Bar Heading', val: texts.languageBarTitle, key: 'languageBarTitle' },
                { label: 'Language Bar Subtitle', val: texts.languageBarSubtitle, key: 'languageBarSubtitle' },
                { label: 'Language Picker Modal Title', val: value.languageSheetTitle, key: 'languageSheetTitle', top: true },
                { label: 'Same-as-Calling WhatsApp Label', val: texts.sameAsPhoneLabel, key: 'sameAsPhoneLabel' },
                { label: 'WhatsApp Synced Prefix', val: texts.whatsappSyncedPrefix, key: 'whatsappSyncedPrefix' },
                { label: 'Security Badge Notice', val: texts.securityEncrypted, key: 'securityEncrypted' },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">{item.label}</label>
                  <input
                    type="text"
                    value={item.val || ''}
                    onChange={(e) => {
                      if (item.top) {
                        onChange({ ...value, [item.key]: e.target.value });
                      } else {
                        onChange({
                          ...value,
                          texts: { ...texts, [item.key]: e.target.value },
                        });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-background border border-border space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent flex items-center gap-1.5">
              <ShieldCheck size={14} /> Astrologer Declaration &amp; Terms Consent Texts
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: 'Declaration Section Heading', key: 'declarationTitle' as const },
                { label: 'Unchecked Validation Error Text', key: 'declarationErrorText' as const },
                { label: 'Terms Consent Prefix', key: 'consentPrefix' as const },
                { label: 'Terms Link Label', key: 'termsLabel' as const },
                { label: 'Terms & Privacy Conjunction', key: 'consentAnd' as const },
                { label: 'Privacy Policy Link Label', key: 'privacyLabel' as const },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">{item.label}</label>
                  <input
                    type="text"
                    value={(texts[item.key] as string) || ''}
                    onChange={(e) =>
                      onChange({ ...value, texts: { ...texts, [item.key]: e.target.value } })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground"
                  />
                </div>
              ))}
            </div>

            {renderStringArrayEditor(
              'Mandatory Declaration Checkbox Items (All items shown above Submit)',
              texts.declarations || [],
              (nextDeclarations) =>
                onChange({ ...value, texts: { ...texts, declarations: nextDeclarations } })
            )}
          </div>

          <div className="p-4 rounded-2xl bg-background border border-border space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent flex items-center gap-1.5">
              <FileText size={14} /> KYC, Upload &amp; Field Micro-Labels (100% Dynamic)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: 'Aadhaar Number Input Label', key: 'aadhaarNumberLabel' as const },
                { label: 'Aadhaar Upload Prompt', key: 'aadhaarUploadPrompt' as const },
                { label: 'Aadhaar Upload Hint', key: 'aadhaarUploadHint' as const },
                { label: 'PAN Number Input Label', key: 'panNumberLabel' as const },
                { label: 'PAN Upload Prompt', key: 'panUploadPrompt' as const },
                { label: 'PAN Upload Hint', key: 'panUploadHint' as const },
                { label: 'KYC Ready Badge Text', key: 'kycReadyBadge' as const },
                { label: 'Mandatory Badge Text', key: 'mandatoryBadge' as const },
                { label: 'Optional Badge Text', key: 'optionalBadge' as const },
                { label: 'Certificate Title Field Label', key: 'supportingDocTitleLabel' as const },
                { label: 'Certificate Title Placeholder', key: 'supportingDocTitlePlaceholder' as const },
                { label: 'Certificate Category Label', key: 'supportingDocCategoryLabel' as const },
                { label: 'Attach Document Button Label', key: 'attachDocumentBtn' as const },
                { label: 'Attached Documents Heading', key: 'attachedDocsHeading' as const },
                { label: 'Other Specialisation Input Label', key: 'otherSpecLabel' as const },
                { label: 'Other Specialisation Placeholder', key: 'otherSpecPlaceholder' as const },
                { label: 'Other Language Input Label', key: 'otherLangLabel' as const },
                { label: 'Other Language Placeholder', key: 'otherLangPlaceholder' as const },
                { label: 'Specialisations Selected Suffix', key: 'specialisationsCountSuffix' as const },
                { label: 'Remedy Areas Selected Suffix', key: 'remedyAreasCountSuffix' as const },
                { label: 'Languages Selected Prefix', key: 'languagesCountPrefix' as const },
                { label: 'Loading Remedies Text', key: 'loadingRemediesText' as const },
                { label: 'Single Select Default Placeholder', key: 'selectOptionPlaceholder' as const },
                { label: 'Multi Select Default Placeholder', key: 'selectOptionsPlaceholder' as const },
                { label: 'Select All Hint (Dropdowns)', key: 'selectAllApplyHint' as const },
                { label: 'Done Button Label (Dropdowns)', key: 'doneBtnLabel' as const },
                { label: 'Generic File Upload Prompt', key: 'uploadDropzonePrompt' as const },
                { label: 'Generic File Upload Hint', key: 'uploadDropzoneHint' as const },
                { label: 'Attached File Default Name', key: 'attachedFileDefault' as const },
                { label: 'Remove Attachment Button Label', key: 'removeBtnLabel' as const },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">{item.label}</label>
                  <input
                    type="text"
                    value={(texts[item.key] as string) || ''}
                    onChange={(e) =>
                      onChange({ ...value, texts: { ...texts, [item.key]: e.target.value } })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-background border border-border space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent flex items-center gap-1.5">
              <ShieldCheck size={14} /> Submitted Confirmation Screen Texts
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: 'Status Pill Badge', key: 'confirmationBadge' as const },
                { label: 'Confirmation Heading', key: 'confirmationTitle' as const },
                { label: 'Status Card Heading', key: 'confirmationStatusTitle' as const },
                { label: 'Status Card Value', key: 'confirmationStatusValue' as const },
                { label: 'KYC Attached State Value', key: 'kycAttachedLabel' as const },
                { label: 'KYC Number Provided State Value', key: 'kycProvidedLabel' as const },
                { label: 'KYC Optional State Value', key: 'kycOptionalLabel' as const },
                { label: 'Aadhaar KYC Metric Label', key: 'aadhaarKycLabel' as const },
                { label: 'PAN KYC Metric Label', key: 'panKycLabel' as const },
                { label: 'Certificates Count Text ({count})', key: 'certificatesUploadedLabel' as const },
                { label: 'Certificates Metric Label', key: 'certificatesLabel' as const },
                { label: 'What Happens Next Title', key: 'whatHappensNextTitle' as const },
                { label: 'Return to Astrologer Sign In Button (App)', key: 'returnToSignInLabel' as const },
                { label: 'Return Home Button Label (Web)', key: 'returnHomeLabel' as const },
                { label: 'Reference ID Prefix', key: 'referencePrefix' as const },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">{item.label}</label>
                  <input
                    type="text"
                    value={(texts[item.key] as string) || ''}
                    onChange={(e) =>
                      onChange({ ...value, texts: { ...texts, [item.key]: e.target.value } })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground"
                  />
                </div>
              ))}
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                  Confirmation Description (supports {'{name}'} placeholder)
                </label>
                <textarea
                  rows={2}
                  value={texts.confirmationDesc || ''}
                  onChange={(e) =>
                    onChange({ ...value, texts: { ...texts, confirmationDesc: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-card border border-border text-xs text-foreground"
                />
              </div>
            </div>

            {renderStringArrayEditor(
              'What Happens Next Steps (Ordered List)',
              texts.whatHappensNextSteps || [],
              (nextSteps) =>
                onChange({ ...value, texts: { ...texts, whatHappensNextSteps: nextSteps } })
            )}
          </div>
        </div>
      )}

      {/* 3. DROPDOWN OPTION LISTS & COUNTRY CODES */}
      {subTab === 'lists' && (
        <div className="space-y-4">
          {renderStringArrayEditor(
            'Primary Specialisations Master List',
            value.specialisations || [],
            (next) => onChange({ ...value, specialisations: next })
          )}
          {renderStringArrayEditor(
            'Strongest Consultation Areas (Ashtadigbandhana Fallback List)',
            value.strongestAreas || [],
            (next) => onChange({ ...value, strongestAreas: next })
          )}
          {renderStringArrayEditor(
            'Consultation Languages List',
            value.consultationLanguages || [],
            (next) => onChange({ ...value, consultationLanguages: next })
          )}
          {renderStringArrayEditor(
            'Supporting Document Categories',
            value.supportingDocCategories || [],
            (next) => onChange({ ...value, supportingDocCategories: next })
          )}

          {/* Phone Codes */}
          <div className="p-4 rounded-2xl bg-background border border-border space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-foreground">Mobile Country Codes</h4>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    phoneCodes: [...(value.phoneCodes || []), { code: '+', label: '' }],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/15 text-accent text-[11px] font-bold cursor-pointer"
              >
                <Plus size={12} /> Add Country Code
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {(value.phoneCodes || []).map((pc, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={pc.code}
                    placeholder="+91"
                    onChange={(e) => {
                      const copy = [...value.phoneCodes];
                      copy[idx] = { ...copy[idx], code: e.target.value };
                      onChange({ ...value, phoneCodes: copy });
                    }}
                    className="w-20 px-2.5 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground"
                  />
                  <input
                    type="text"
                    value={pc.label}
                    placeholder="🇮🇳 +91 (India)"
                    onChange={(e) => {
                      const copy = [...value.phoneCodes];
                      copy[idx] = { ...copy[idx], label: e.target.value };
                      onChange({ ...value, phoneCodes: copy });
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        phoneCodes: value.phoneCodes.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
