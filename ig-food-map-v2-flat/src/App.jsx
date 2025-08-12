import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Papa from "papaparse";

/**
 * IG Food Map — MVP v2
 * Adds:
 * - Instagram Embed preview (oEmbed)
 * - Mapbox Places search + auto geocoding (set VITE_MAPBOX_TOKEN)
 * - CSV import
 * - Use My Location (recenter map)
 */

// Fix default marker icon path issues
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Demo data
const SAMPLE_PINS = [
  {
    id: "1",
    title: "Nasi Lemak Village",
    igUrl: "https://www.instagram.com/p/XXXXXXXX1",
    lat: 3.139,
    lng: 101.6869,
    cuisine: "Malaysian",
    price: "$$",
    rating: 4.5,
    tags: ["nasi lemak", "spicy", "breakfast"],
    notes: "Sambal on the sweeter side, great fried chicken.",
    addedAt: new Date().toISOString(),
    favorite: true,
  },
  {
    id: "2",
    title: "Tonkotsu Ramen Lab",
    igUrl: "https://www.instagram.com/p/XXXXXXXX2",
    lat: 3.1474,
    lng: 101.698,
    cuisine: "Japanese",
    price: "$$$",
    rating: 4.2,
    tags: ["ramen", "pork", "noodles"],
    notes: "Rich broth, limited seats — go early.",
    addedAt: new Date().toISOString(),
    favorite: false,
  },
  {
    id: "3",
    title: "GELATO 88",
    igUrl: "https://www.instagram.com/p/XXXXXXXX3",
    lat: 3.124,
    lng: 101.673,
    cuisine: "Dessert",
    price: "$",
    rating: 4.0,
    tags: ["gelato", "dessert", "date spot"],
    notes: "Pistachio is the move.",
    addedAt: new Date().toISOString(),
    favorite: false,
  },
];

const LS_KEY = "ig-food-map:pins:v1";
const LS_FIT_KEY = "ig-food-map:fit:view";

function loadPins() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return SAMPLE_PINS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SAMPLE_PINS;
    return parsed;
  } catch {
    return SAMPLE_PINS;
  }
}
function savePins(pins) {
  localStorage.setItem(LS_KEY, JSON.stringify(pins));
}

function Badge({ children, active = false, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-2 py-1 rounded-full border text-xs mr-2 mb-2 ${active ? "bg-black text-white border-black" : "bg-white text-gray-700 border-gray-300"}`}
    >
      {children}
    </button>
  );
}

function Section({ title, children, right }) {
  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}

function ClickToAdd({ onClick }) {
  useMapEvents({
    click(e) {
      onClick && onClick([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
}

function useInstagramEmbed() {
  const [embedReady, setEmbedReady] = useState(false);
  useEffect(() => {
    const interval = setInterval(() => {
      if (window.instgrm && window.instgrm.Embeds) {
        setEmbedReady(true);
        clearInterval(interval);
      }
    }, 300);
    return () => clearInterval(interval);
  }, []);
  const process = () => {
    try {
      window.instgrm?.Embeds?.process();
    } catch {}
  };
  return { embedReady, process };
}

export default function App() {
  const [pins, setPins] = useState(loadPins);
  const [q, setQ] = useState("");
  const [cuisine, setCuisine] = useState("All");
  const [price, setPrice] = useState("All");
  const [minRating, setMinRating] = useState(0);
  const [tagFilter, setTagFilter] = useState(null);

  const [draft, setDraft] = useState({
    title: "",
    igUrl: "",
    cuisine: "",
    price: "$$",
    rating: 4,
    tags: "",
    notes: "",
  });
  const [markerPos, setMarkerPos] = useState(null);
  const [adding, setAdding] = useState(false);
  const [fitView, setFitView] = useState(() => localStorage.getItem(LS_FIT_KEY) === "1");

  const [center, setCenter] = useState([3.139, 101.6869]); // KL
  const [zoom, setZoom] = useState(12);

  // Places search state
  const [placeQ, setPlaceQ] = useState("");
  const [placeOptions, setPlaceOptions] = useState([]);
  const [loadingPlace, setLoadingPlace] = useState(false);
  const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN || "";

  const { process: processIg } = useInstagramEmbed();

  useEffect(() => savePins(pins), [pins]);
  useEffect(() => localStorage.setItem(LS_FIT_KEY, fitView ? "1" : "0"), [fitView]);

  const cuisines = useMemo(() => {
    const s = new Set(pins.map(p => p.cuisine).filter(Boolean));
    return ["All", ...Array.from(s).sort()];
  }, [pins]);

  const tagsUniverse = useMemo(() => {
    const s = new Set(pins.flatMap(p => p.tags ?? []));
    return Array.from(s).sort();
  }, [pins]);

  const filtered = useMemo(() => {
    const text = q.trim().toLowerCase();
    return pins.filter(p => {
      const passText = !text ||
        p.title.toLowerCase().includes(text) ||
        p.igUrl.toLowerCase().includes(text) ||
        p.cuisine.toLowerCase().includes(text) ||
        (p.tags || []).some(t => t.toLowerCase().includes(text)) ||
        p.notes.toLowerCase().includes(text);
      const passCuisine = cuisine === "All" || p.cuisine === cuisine;
      const passPrice = price === "All" || p.price === price;
      const passRating = (p.rating || 0) >= minRating;
      const passTag = !tagFilter || (p.tags || []).includes(tagFilter);
      return passText && passCuisine && passPrice && passRating && passTag;
    });
  }, [pins, q, cuisine, price, minRating, tagFilter]);

  const mapBounds = useMemo(() => {
    if (!fitView || filtered.length === 0) return null;
    const latlngs = filtered.map(p => [p.lat, p.lng]);
    return L.latLngBounds(latlngs);
  }, [filtered, fitView]);

  function addPinFromDraft() {
    if (!markerPos) return alert("Click on the map or search a place to set a location for this pin.");
    if (!draft.title.trim()) return alert("Please add a title.");
    const newPin = {
      id: crypto.randomUUID(),
      title: draft.title.trim(),
      igUrl: draft.igUrl.trim(),
      lat: markerPos[0],
      lng: markerPos[1],
      cuisine: draft.cuisine.trim() || "Other",
      price: draft.price || "$$",
      rating: Number(draft.rating) || 0,
      tags: draft.tags.split(",").map(t => t.trim()).filter(Boolean),
      notes: draft.notes,
      addedAt: new Date().toISOString(),
      favorite: false,
    };
    setPins(prev => [newPin, ...prev]);
    setDraft({ title: "", igUrl: "", cuisine: "", price: "$$", rating: 4, tags: "", notes: "" });
    setMarkerPos(null);
    setAdding(false);
  }

  function removePin(id) {
    if (confirm("Remove this pin?")) {
      setPins(prev => prev.filter(p => p.id !== id));
    }
  }

  function toggleFav(id) {
    setPins(prev => prev.map(p => (p.id === id ? { ...p, favorite: !p.favorite } : p)));
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(pins, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ig-food-map.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!Array.isArray(data)) throw new Error("Invalid file");
        if (!data.every(d => typeof d.lat === "number" && typeof d.lng === "number")) {
          throw new Error("Invalid pins");
        }
        setPins(data);
      } catch (e) {
        alert("Failed to import JSON: " + (e?.message || e));
      }
    };
    reader.readAsText(file);
  }

  function importCsv(file) {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        try {
          const rows = results.data;
          const parsed = rows.map((r) => ({
            id: crypto.randomUUID(),
            title: String(r.title || r.name || "").trim(),
            igUrl: String(r.igUrl || r.instagram || r.url || "").trim(),
            lat: Number(r.lat),
            lng: Number(r.lng),
            cuisine: String(r.cuisine || r.category || "Other"),
            price: String(r.price || "$$"),
            rating: Number(r.rating || 0),
            tags: String(r.tags || "").split(",").map(t => t.trim()).filter(Boolean),
            notes: String(r.notes || ""),
            addedAt: new Date().toISOString(),
            favorite: false,
          })).filter(p => !Number.isNaN(p.lat) && !Number.isNaN(p.lng) && p.title);
          if (parsed.length === 0) throw new Error("No valid rows found");
          setPins(prev => [...parsed, ...prev]);
          alert("Imported " + parsed.length + " pins from CSV.");
        } catch (e) {
          alert("CSV import failed: " + (e?.message || e));
        }
      },
      error: (err) => alert("CSV parse error: " + err.message),
    });
  }

  async function searchPlaces(q) {
    if (!mapboxToken) return;
    setLoadingPlace(true);
    try {
      const url = new URL(\`https://api.mapbox.com/geocoding/v5/mapbox.places/\${encodeURIComponent(q)}.json\`);
      url.searchParams.set("access_token", mapboxToken);
      url.searchParams.set("limit", "5");
      url.searchParams.set("language", "en");
      const res = await fetch(url.toString());
      const json = await res.json();
      const opts = (json.features || []).map(f => ({
        id: f.id,
        name: f.text,
        place_name: f.place_name,
        center: f.center, // [lng, lat]
      }));
      setPlaceOptions(opts);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingPlace(false);
    }
  }

  function selectPlace(opt) {
    const [lng, lat] = opt.center;
    setCenter([lat, lng]);
    setZoom(15);
    setMarkerPos([lat, lng]);
    setPlaceOptions([]);
    setPlaceQ(opt.place_name);
  }

  function useMyLocation() {
    if (!navigator.geolocation) return alert("Geolocation is not supported on this device.");
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      setCenter([latitude, longitude]);
      setZoom(14);
    }, (err) => {
      alert("Unable to get your location: " + err.message);
    });
  }

  function MapFitBounds() {
    const map = useMapEvents({});
    useEffect(() => {
      if (mapBounds) {
        map.fitBounds(mapBounds.pad(0.1));
      }
    }, [mapBounds]);
    useEffect(() => {
      map.setView(center, zoom);
    }, [center, zoom]);
    return null;
  }

  function InstagramPreview({ url }) {
    const [show, setShow] = useState(false);
    const containerRef = useRef(null);
    useEffect(() => {
      if (show) {
        const t = setTimeout(() => {
          try { window.instgrm?.Embeds?.process?.(); } catch {}
        }, 50);
        return () => clearTimeout(t);
      }
    }, [show]);
    if (!url) return null;
    return (
      <div className="mt-2">
        {!show ? (
          <button onClick={() => setShow(true)} className="px-2 py-1 rounded border text-xs">Preview Instagram</button>
        ) : (
          <div ref={containerRef}>
            <blockquote className="instagram-media" data-instgrm-permalink={url} data-instgrm-version="14"></blockquote>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full grid md:grid-cols-[360px_1fr] bg-gray-50 text-gray-900">
      {/* Sidebar */}
      <aside className="p-4 md:h-screen md:overflow-y-auto bg-white border-r">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-xl font-bold">IG Food Map</h1>
          <div className="flex items-center gap-2">
            <button onClick={useMyLocation} className="px-3 py-2 rounded-xl border text-sm">Use my location</button>
            <button
              onClick={() => setAdding(a => !a)}
              className="px-3 py-2 rounded-xl bg-black text-white text-sm shadow"
            >
              {adding ? "Close" : "+ Add Pin"}
            </button>
          </div>
        </div>
        <p className="text-xs text-gray-500 mb-4">Paste Instagram food reviews, search a place, drop a pin on the map, filter by cuisine & tags, and export your list.</p>

        {/* Global Search */}
        <div className="mb-3">
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search name, tag, notes..."
            className="w-full rounded-xl border px-3 py-2 text-sm"
          />
        </div>

        {/* Places Search */}
        <Section title="Find a place" right={<span className="text-[11px] text-gray-500">{mapboxToken ? "" : "Set VITE_MAPBOX_TOKEN"}</span>}>
          <div className="relative">
            <input
              value={placeQ}
              onChange={e => {
                setPlaceQ(e.target.value);
                if (e.target.value.trim().length >= 3 && mapboxToken) {
                  searchPlaces(e.target.value.trim());
                } else {
                  setPlaceOptions([]);
                }
              }}
              placeholder={mapboxToken ? "Search address, shop, mall..." : "Set VITE_MAPBOX_TOKEN in Vercel"}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
            {loadingPlace && <div className="absolute right-2 top-2 text-xs text-gray-400">…</div>}
            {placeOptions.length > 0 && (
              <div className="absolute z-10 mt-1 w-full bg-white border rounded-xl shadow max-h-56 overflow-auto">
                {placeOptions.map(opt => (
                  <button key={opt.id} onClick={() => selectPlace(opt)} className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50">
                    {opt.place_name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Section>

        {/* Filters */}
        <Section title="Filters" right={
          <label className="text-xs flex items-center gap-2">
            <input type="checkbox" checked={fitView} onChange={e => setFitView(e.target.checked)} />
            Auto-zoom
          </label>
        }>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <select value={cuisine} onChange={e => setCuisine(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">
              {cuisines.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select value={price} onChange={e => setPrice(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">
              {['All', '$', '$$', '$$$', '$$$$'].map(p => (
                <option key={p} value={p}>{p === 'All' ? 'Any $' : p}</option>
              ))}
            </select>
            <div className="col-span-2 flex items-center gap-3">
              <label className="text-xs text-gray-600">Min rating</label>
              <input type="range" min="0" max="5" step="0.5" value={minRating}
                onChange={e => setMinRating(Number(e.target.value))} />
              <span className="text-xs w-8">{minRating}</span>
            </div>
          </div>
          {/* Tag chips */}
          <div className="flex flex-wrap">
            <Badge active={!tagFilter} onClick={() => setTagFilter(null)}>All tags</Badge>
            {tagsUniverse.map(t => (
              <Badge key={t} active={tagFilter === t} onClick={() => setTagFilter(t)}>{t}</Badge>
            ))}
          </div>
        </Section>

        {/* Data */}
        <Section title="Data">
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={exportJson} className="px-3 py-2 rounded-xl border text-sm">Export JSON</button>
            <label className="px-3 py-2 rounded-xl border text-sm cursor-pointer">
              Import JSON
              <input type="file" accept="application/json" className="hidden" onChange={e => {
                const f = e.target.files?.[0];
                if (f) importJson(f);
              }} />
            </label>
            <label className="px-3 py-2 rounded-xl border text-sm cursor-pointer">
              Import CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={e => {
                const f = e.target.files?.[0];
                if (f) importCsv(f);
              }} />
            </label>
          </div>
          <div className="text-[11px] text-gray-500 mt-1">CSV columns: title, igUrl, lat, lng, cuisine, price, rating, tags, notes</div>
        </Section>

        {/* Add form */}
        {adding && (
          <Section title="New Pin">
            <div className="space-y-2">
              <input
                value={draft.title}
                onChange={e => setDraft({ ...draft, title: e.target.value })}
                placeholder="Place name"
                className="w-full rounded-xl border px-3 py-2 text-sm"
              />
              <input
                value={draft.igUrl}
                onChange={e => setDraft({ ...draft, igUrl: e.target.value })}
                placeholder="Instagram post URL"
                className="w-full rounded-xl border px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={draft.cuisine}
                  onChange={e => setDraft({ ...draft, cuisine: e.target.value })}
                  placeholder="Cuisine (e.g., Malaysian)"
                  className="rounded-xl border px-3 py-2 text-sm"
                />
                <select
                  value={draft.price}
                  onChange={e => setDraft({ ...draft, price: e.target.value })}
                  className="rounded-xl border px-3 py-2 text-sm"
                >
                  {['$', '$$', '$$$', '$$$$'].map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.5}
                  value={draft.rating}
                  onChange={e => setDraft({ ...draft, rating: Number(e.target.value) })}
                  placeholder="Rating"
                  className="rounded-xl border px-3 py-2 text-sm"
                />
                <input
                  value={draft.tags}
                  onChange={e => setDraft({ ...draft, tags: e.target.value })}
                  placeholder="Tags (comma-separated)"
                  className="rounded-xl border px-3 py-2 text-sm"
                />
              </div>
              <textarea
                value={draft.notes}
                onChange={e => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Notes (taste, tips, opening hours, etc.)"
                className="w-full rounded-xl border px-3 py-2 text-sm min-h-[72px]"
              />
              <div className="text-xs text-gray-500">Tip: Click on the map or select a place above to set the pin. Drag it to fine-tune.</div>
              <button onClick={addPinFromDraft} className="px-3 py-2 rounded-xl bg-black text-white text-sm w-full">Save Pin</button>
            </div>
          </Section>
        )}
      </aside>

      {/* Map + List */}
      <main className="md:h-screen overflow-y-auto">
        <div className="relative h-[50vh] md:h-[60vh]">
          <MapContainer
            center={center}
            zoom={zoom}
            className="h-full w-full z-0"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <ClickToAdd onClick={setMarkerPos} />
            {mapBounds && <MapFitBounds />}

            {markerPos && (
              <Marker
                position={markerPos}
                draggable
                eventHandlers={{ dragend: (e) => {
                  const ll = e.target.getLatLng();
                  setMarkerPos([ll.lat, ll.lng]);
                }}}
              >
                <Popup>New pin location</Popup>
              </Marker>
            )}

            {filtered.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lng]}>
                <Popup>
                  <div className="text-sm">
                    <div className="font-semibold mb-1 flex items-center justify-between gap-3">
                      <span>{p.title}</span>
                      <button
                        onClick={() => toggleFav(p.id)}
                        className={`text-xs px-2 py-1 rounded ${p.favorite ? 'bg-yellow-300' : 'bg-gray-200'}`}
                      >
                        {p.favorite ? '★' : '☆'}
                      </button>
                    </div>
                    <div className="text-xs text-gray-600 mb-1">{p.cuisine} • {p.price} • ⭐ {p.rating}</div>
                    {p.tags?.length > 0 && (
                      <div className="text-xs mb-2">{p.tags.map(t => (
                        <span key={t} className="inline-block mr-1 mb-1 px-2 py-0.5 bg-gray-100 rounded-full">#{t}</span>
                      ))}</div>
                    )}
                    {p.notes && <div className="text-xs mb-2">{p.notes}</div>}
                    {p.igUrl && (
                      <>
                        <a href={p.igUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">Open Instagram</a>
                        <InstagramPreview url={p.igUrl} />
                      </>
                    )}
                    <div className="mt-2 flex gap-2">
                      <button onClick={() => toggleFav(p.id)} className="px-2 py-1 rounded border text-xs">{p.favorite ? 'Unfave' : 'Favorite'}</button>
                      <button onClick={() => removePin(p.id)} className="px-2 py-1 rounded border text-xs">Delete</button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        {/* Results list */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-semibold">Places ({filtered.length})</h2>
            <div className="text-xs text-gray-500">Showing filtered results</div>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map(p => (
              <div key={p.id} className="bg-white rounded-2xl shadow p-3 border">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold">{p.title}</div>
                    <div className="text-xs text-gray-600">{p.cuisine} • {p.price} • ⭐ {p.rating}</div>
                  </div>
                  <button onClick={() => toggleFav(p.id)} className={`text-xs px-2 py-1 rounded ${p.favorite ? 'bg-yellow-300' : 'bg-gray-200'}`}>{p.favorite ? '★' : '☆'}</button>
                </div>
                {p.tags?.length > 0 && (
                  <div className="mt-2 text-xs text-gray-700">{p.tags.map(t => (
                    <span key={t} className="inline-block mr-1 mb-1 px-2 py-0.5 bg-gray-100 rounded-full">#{t}</span>
                  ))}</div>
                )}
                {p.notes && <div className="mt-2 text-xs">{p.notes}</div>}
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <a href={p.igUrl} target="_blank" rel="noreferrer" className="underline">Instagram</a>
                  <a
                    href={`https://www.google.com/maps?q=${encodeURIComponent(p.title)}@${p.lat},${p.lng}`}
                    target="_blank" rel="noreferrer" className="underline"
                  >
                    Directions
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
