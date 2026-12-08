import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Clock,
  MapPin,
  Menu,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import dsaNotesImg from '../assets/images/dsa_handwritten_notes_1796698308823.jpg';
import electronicsKitImg from '../assets/images/electronics_lab_kit_1796698319483.jpg';
import drafterKitImg from '../assets/images/engineering_drafter_kit_1796698311073.jpg';
import osTextbookImg from '../assets/images/os_architecture_textbook_1796698313051.jpg';
import type {
  MaterialCondition,
  MaterialListing,
  UserProfile,
} from '../types/index';
import { DynamicWatermark } from './PrivacyShield';
import { TiltCard3D } from './TiltCard3D';

interface MaterialsBoardProps {
  user: UserProfile;
  materials: MaterialListing[];
  bookmarkIds: string[];
  selectedMaterialId: string | null;
  onSelectMaterial: (material: MaterialListing) => void;
  onToggleBookmark: (materialId: string) => void;
  onCreateMaterial: (listing: MaterialListing) => void;
  onOpenMobileNav: () => void;
}

const CATEGORIES: ('All' | MaterialListing['category'])[] = [
  'All',
  'Notes',
  'Textbook',
  'Lab Kit',
  'Drafter & Tools',
];

const CONDITIONS: MaterialCondition[] = [
  'Like New',
  'Gently Used',
  'Annotated',
  'Lab Ready',
];

const SEMESTERS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
];

const PRESET_PHOTOS = [
  {
    label: 'Handwritten Notebook',
    url: dsaNotesImg,
  },
  {
    label: 'Mini-Drafter Kit',
    url: drafterKitImg,
  },
  {
    label: 'Digital Lab Kit',
    url: electronicsKitImg,
  },
  {
    label: 'Reference Textbook',
    url: osTextbookImg,
  },
];

interface SafeMaterialImageProps {
  src: string;
  alt: string;
  title: string;
}

export const SafeMaterialImage: React.FC<SafeMaterialImageProps> = ({
  src,
  alt,
  title,
}) => {
  const normalizedSrc = src.startsWith('/src/assets/') ? `.${src}` : src;
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [normalizedSrc]);

  if (errored || !normalizedSrc) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#131B2E] via-[#101829] to-[#0B0F19] flex flex-col items-center justify-center p-4 text-center">
        <BookOpen className="w-7 h-7 text-indigo-400/70 mb-2" />
        <p className="text-xs text-slate-400 line-clamp-2">{title}</p>
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setErrored(true)}
      className="w-full h-full object-cover cv-protected-media transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
};

export const MaterialsBoard: React.FC<MaterialsBoardProps> = ({
  user,
  materials,
  bookmarkIds,
  selectedMaterialId,
  onSelectMaterial,
  onToggleBookmark,
  onCreateMaterial,
  onOpenMobileNav,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All' | 'Saved' | MaterialListing['category']>('All');
  const [semesterFilter, setSemesterFilter] = useState<string>('All');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState('Semester 3');
  const [category, setCategory] = useState<MaterialListing['category']>('Notes');
  const [condition, setCondition] = useState<MaterialCondition>('Gently Used');
  const [priceLabel, setPriceLabel] = useState('Free to borrow (1 sem)');
  const [pickupSpot, setPickupSpot] = useState('');
  const [availabilityWindow, setAvailabilityWindow] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState(PRESET_PHOTOS[0].url);
  const [formError, setFormError] = useState('');

  const filteredMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((item) => {
      if (activeCategory === 'Saved' && !bookmarkIds.includes(item.id)) return false;
      if (activeCategory !== 'All' && activeCategory !== 'Saved' && item.category !== activeCategory) {
        return false;
      }
      if (semesterFilter !== 'All' && item.semester !== semesterFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.semester.toLowerCase().includes(q) ||
        item.pickupSpot.toLowerCase().includes(q) ||
        item.seniorHandle.toLowerCase().includes(q)
      );
    });
  }, [materials, bookmarkIds, query, activeCategory, semesterFilter]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitListing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim() || !pickupSpot.trim() || !description.trim()) {
      setFormError('Please fill in material title, subject, pickup spot, and description.');
      return;
    }
    setFormError('');

    const newListing: MaterialListing = {
      id: `mat_${Date.now()}`,
      title: title.trim(),
      subject: subject.trim(),
      semester,
      category,
      condition,
      description: description.trim(),
      imageUrl,
      priceLabel: priceLabel.trim() || 'Free to borrow',
      seniorId: user.id,
      seniorHandle: user.handle,
      seniorAvatarPreset: user.avatarPreset,
      seniorDepartment: `${user.department} · ${user.yearLabel}`,
      pickupSpot: pickupSpot.trim(),
      availabilityWindow: availabilityWindow.trim() || 'Weekdays, 4:00 PM – 6:00 PM',
      postedAt: 'Just now',
    };

    onCreateMaterial(newListing);
    onSelectMaterial(newListing);
    setShowCreateModal(false);
    setTitle('');
    setSubject('');
    setPickupSpot('');
    setAvailabilityWindow('');
    setDescription('');
  };

  return (
    <section
      aria-label="Senior Study Material Exchange"
      className="flex-1 flex flex-col min-w-0 h-screen bg-[#0B0F19]/40 overflow-hidden"
    >
      {/* Top Bar */}
      <header className="h-16 px-5 lg:px-7 border-b border-white/[0.07] bg-[#0D1322]/84 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation sidebar"
            className="p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] lg:hidden shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-semibold text-white truncate">
              Study Materials Exchange
            </h1>
            <p className="text-xs text-slate-400 truncate hidden sm:block">
              Peer-to-peer textbooks, handwritten notes, lab kits, and drafters from verified seniors
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-medium px-3.5 py-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>List Material</span>
        </button>
      </header>

      {/* Filter & Search Toolbar */}
      <div className="px-4 lg:px-6 py-3.5 border-b border-white/[0.06] bg-[#0C111E]/82 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="cv-materials-search" className="sr-only">
              Search study materials
            </label>
            <input
              id="cv-materials-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search subjects, notes, pickup spots…"
              className="w-full rounded-xl bg-[#111827] border border-white/10 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
            />
          </div>

          <label htmlFor="cv-semester-filter" className="sr-only">
            Filter by semester
          </label>
          <select
            id="cv-semester-filter"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="rounded-xl bg-[#111827] border border-white/10 px-2.5 py-2 text-xs text-slate-300 focus:outline-none focus:border-indigo-400 shrink-0"
          >
            <option value="All">All Semesters</option>
            {SEMESTERS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div
          className="flex items-center gap-1 overflow-x-auto pb-0.5 xl:pb-0"
          role="group"
          aria-label="Filter materials by category"
        >
          {[...CATEGORIES, 'Saved' as const].map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                    : 'bg-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                {cat === 'Saved' && bookmarkIds.length > 0 ? `Saved (${bookmarkIds.length})` : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Materials Grid */}
      <div
        className="flex-1 overflow-y-auto p-4 lg:p-6 cv-protected-surface"
        onContextMenu={(e) => e.preventDefault()}
      >
        {filteredMaterials.length === 0 ? (
          <div className="max-w-md mx-auto py-20 text-center space-y-3">
            <p className="text-base font-medium text-slate-200">
              {activeCategory === 'Saved'
                ? 'No bookmarked study materials yet.'
                : 'No study materials match your filter.'}
            </p>
            <p className="text-sm text-slate-400">
              {activeCategory === 'Saved'
                ? 'Save notes or textbooks you want to borrow later and they will appear here.'
                : 'Try a broader subject keyword or clear the active filters.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveCategory('All');
                setSemesterFilter('All');
              }}
              className="inline-flex items-center px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-white transition-colors"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl mx-auto"
            data-testid="materials-grid"
          >
            {filteredMaterials.map((item) => {
              const isSelected = selectedMaterialId === item.id;
              const isSaved = bookmarkIds.includes(item.id);
              return (
                <TiltCard3D key={item.id} maxTiltDeg={5} glareColor="rgba(52, 211, 153, 0.12)">
                  <article
                    className={`group relative h-full rounded-2xl bg-[#111827]/88 border overflow-hidden transition-colors flex flex-col cv-3d-surface ${
                      isSelected
                        ? 'border-indigo-400/60 ring-1 ring-indigo-500/30'
                        : 'border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBookmark(item.id);
                      }}
                      aria-pressed={isSaved}
                      aria-label={isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
                      className={`absolute top-2.5 right-2.5 z-20 p-2 rounded-lg border transition-colors ${
                        isSaved
                          ? 'bg-indigo-500/90 border-indigo-300/60 text-white'
                          : 'bg-[#0B0F19]/85 border-white/15 text-slate-300 hover:text-white hover:bg-[#0B0F19]'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectMaterial(item)}
                      aria-label={`Inspect study material: ${item.title}`}
                      className="text-left flex-1 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    >
                      {/* 4:3 Protected Media */}
                      <div className="relative aspect-[4/3] w-full bg-[#0D1322] overflow-hidden border-b border-white/[0.06]">
                        <SafeMaterialImage
                          src={item.imageUrl}
                          alt={item.title}
                          title={item.title}
                        />
                        <DynamicWatermark handle={user.handle} />
                        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0F19]/90 via-[#0B0F19]/35 to-transparent pointer-events-none" />
                        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs">
                          <span className="font-mono text-emerald-300 font-medium">
                            {item.priceLabel}
                          </span>
                          <span className="font-mono text-[11px] text-slate-300">
                            {item.postedAt}
                          </span>
                        </div>
                      </div>

                      {/* Clean Unboxed Metadata + Content */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-1.5">
                            <span className="text-indigo-300 font-medium">{item.semester}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-300/90">{item.condition}</span>
                          </p>
                          <h2 className="mt-1.5 font-display text-base font-semibold text-white leading-snug group-hover:text-indigo-200 transition-colors">
                            {item.title}
                          </h2>
                          <p className="mt-1 text-xs text-slate-400 truncate">{item.subject}</p>
                        </div>

                        <div className="pt-3 border-t border-white/[0.06] space-y-1.5 text-xs text-slate-400">
                          <p className="flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="truncate">{item.pickupSpot}</span>
                          </p>
                          <p className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 truncate">
                              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="truncate">{item.availabilityWindow}</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-300 shrink-0">
                              {item.seniorHandle}
                            </span>
                          </p>
                        </div>
                      </div>
                    </button>
                  </article>
                </TiltCard3D>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Material Listing Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="list-material-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-white/12 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <h2 id="list-material-modal-title" className="font-display text-base font-semibold text-white">
                List Study Material for Peers
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close list material form"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitListing}
              noValidate
              className="p-6 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              <div>
                <label htmlFor="mat-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Material Title
                </label>
                <input
                  id="mat-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Signals & Systems Handwritten Notes + Solved PyQs"
                  className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Subject Code &amp; Name
                  </label>
                  <input
                    id="mat-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., EC204 · Signals"
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label htmlFor="mat-semester" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Semester
                  </label>
                  <select
                    id="mat-semester"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-400"
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="mat-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Category
                  </label>
                  <select
                    id="mat-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MaterialListing['category'])}
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-400"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mat-condition" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Condition
                  </label>
                  <select
                    id="mat-condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as MaterialCondition)}
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-400"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mat-terms" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Terms
                  </label>
                  <input
                    id="mat-terms"
                    type="text"
                    value={priceLabel}
                    onChange={(e) => setPriceLabel(e.target.value)}
                    placeholder="Free to borrow"
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-pickup" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Campus Pickup Spot
                  </label>
                  <input
                    id="mat-pickup"
                    type="text"
                    value={pickupSpot}
                    onChange={(e) => setPickupSpot(e.target.value)}
                    placeholder="e.g., Central Library Canteen"
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label htmlFor="mat-window" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Availability Window
                  </label>
                  <input
                    id="mat-window"
                    type="text"
                    value={availabilityWindow}
                    onChange={(e) => setAvailabilityWindow(e.target.value)}
                    placeholder="e.g., Mon–Thu, 4:30 PM – 6:00 PM"
                    className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mat-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Detailed Description
                </label>
                <textarea
                  id="mat-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe chapters covered, condition notes, or handover instructions…"
                  className="w-full rounded-xl bg-[#0B0F19] border border-white/10 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>

              {/* Photo Upload or Preset */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-300">Material Photo</span>
                  <label className="inline-flex items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload high-res photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_PHOTOS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setImageUrl(preset.url)}
                      className={`rounded-lg overflow-hidden border aspect-[4/3] ${
                        imageUrl === preset.url
                          ? 'border-indigo-400 ring-1 ring-indigo-400'
                          : 'border-white/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs text-rose-400">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-medium text-white transition-colors"
                >
                  Publish Listing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
