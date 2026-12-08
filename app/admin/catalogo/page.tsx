// app/admin/catalogo/page.tsx
"use client";

import { useEffect, useState, useRef } from "react";
import {
  Plus,
  Image as ImageIcon,
  AlertCircle,
  CheckCircle2,
  Pencil,
  Loader2,
  X,
} from "lucide-react";
import Link from "next/link";

type CatalogItem = {
  id: string;
  name: string;
  category: string;
  basePrice: number | string;
  description?: string | null;
  imageUrl?: string | null;
};

export default function AdminCatalogPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Lista y edición de la descripción de productos existentes.
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadItems = async () => {
    try {
      const res = await fetch("/api/admin/catalog/list", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      // El formulario de creación sigue disponible aunque falle el listado.
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    const formData = new FormData(e.currentTarget);

    try {
      const res = await fetch("/api/admin/catalog", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Error al crear el producto");
      } else {
        setSuccess(true);
        if (formRef.current) formRef.current.reset();
        loadItems();
      }
    } catch (err: any) {
      setError("Error de conexión con el servidor");
    } finally {
      setLoading(false);
    }
  }

  function startEditing(item: CatalogItem) {
    setEditingId(item.id);
    setEditDescription(item.description ?? "");
  }

  async function saveDescription(id: string) {
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/catalog", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, description: editDescription }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo actualizar la descripción.");
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, description: editDescription.trim() || null }
            : item
        )
      );
      setEditingId(null);
      setEditDescription("");
    } catch {
      setError("Error de conexión al actualizar el producto.");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <div className="flex justify-between items-end mb-10">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display font-black text-[#0B1938] uppercase tracking-tight">Catálogo de Productos</h1>
          <p className="text-slate-500 mt-2 font-medium">Crea los platos, menús y bebidas que luego asignarás a los eventos.</p>
        </div>
        <Link href="/admin" className="text-sm font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-2 transition-all duration-200">
          Volver al Panel
        </Link>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-600 p-4 mb-6 rounded-xl text-sm font-bold flex items-center gap-2"><AlertCircle className="w-5 h-5"/> {error}</div>}
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 p-4 mb-6 rounded-xl text-sm font-bold flex items-center gap-2"><CheckCircle2 className="w-5 h-5"/> Producto creado correctamente.</div>}

      <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm max-w-3xl">
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Nombre del Producto</label>
              <input name="name" required placeholder="Ej: Ceviche Clásico" className="w-full bg-white border border-gray-200 rounded-lg p-3.5 text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 outline-none transition-all duration-200" />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Categoría</label>
              <select name="category" required className="w-full bg-white border border-gray-200 rounded-lg p-3.5 text-slate-800 focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 outline-none transition-all duration-200">
                <option value="ENTRADA">Entrada</option>
                <option value="FONDO">Fondo / Plato Principal</option>
                <option value="POSTRE">Postre</option>
                <option value="BEBIDA">Bebida</option>
                <option value="COCTEL">Cóctel</option>
                <option value="SNACK">Snack</option>
                <option value="ADDON">Addon (Extra)</option>
                <option value="ESTACION_FONDOS">Estación de Fondos</option>
                <option value="ESTACION_POSTRES">Estación de Postres</option>
                <option value="ESTACION_PACHAMANCA">Estación de Pachamanca</option>
                <option value="ESTACION_BEBIDAS">Estación de Bebidas</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Precio Base (S/)</label>
              <input name="basePrice" type="number" step="0.01" required placeholder="Ej: 35.00" className="w-full bg-white border border-gray-200 rounded-lg p-3.5 text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 outline-none transition-all duration-200" />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                <ImageIcon className="w-4 h-4" /> Foto del Producto (Opcional)
              </label>
              <input name="image" type="file" accept="image/*" className="w-full bg-white border border-gray-200 rounded-lg px-4 py-3 text-slate-600 focus:border-[#1D5BFF] outline-none file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-bold file:bg-[#1D5BFF] file:text-white hover:file:bg-[#1749D6] file:transition-all duration-200 file:cursor-pointer" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Descripción (Opcional)</label>
            <textarea name="description" rows={3} maxLength={500} placeholder="Detalles del plato o bebida..." className="w-full bg-white border border-gray-200 rounded-lg p-3.5 text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 outline-none transition-all duration-200"></textarea>
          </div>

          <button type="submit" disabled={loading} className="w-full bg-[#1D5BFF] hover:bg-[#1749D6] text-white font-bold py-4 rounded-xl uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all duration-200 shadow-sm mt-4 disabled:opacity-50">
            <Plus className="w-5 h-5" /> {loading ? "Guardando..." : "Crear Producto"}
          </button>
        </form>
      </div>

      {/* PRODUCTOS EXISTENTES: editar la descripción que ve el cliente */}
      <div className="mt-12 max-w-5xl">
        <h2 className="text-xl font-display font-black text-[#0B1938] uppercase tracking-tight mb-4">
          Descripciones del catálogo
        </h2>
        <p className="text-sm text-slate-500 mb-6">
          Lo que escribas aquí aparece en la flechita de cada producto en la
          página del evento.
        </p>

        {loadingList ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando productos...
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm italic text-slate-400">
            Aún no hay productos en el catálogo.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0B1938]">
                      {item.name}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      S/ {Number(item.basePrice).toFixed(2)} · {item.category}
                    </p>
                  </div>
                  {editingId !== item.id && (
                    <button
                      type="button"
                      onClick={() => startEditing(item)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#1D5BFF]/20 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#1D5BFF] transition-colors active:scale-95 hover:bg-[#1D5BFF]/5"
                    >
                      <Pencil className="h-3 w-3" /> Editar
                    </button>
                  )}
                </div>

                {editingId === item.id ? (
                  <div className="mt-3">
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Descripción del producto..."
                      className="w-full resize-none rounded-lg border border-gray-200 p-2.5 text-sm text-slate-800 outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10"
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => saveDescription(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BFF] px-3 py-2 text-[10px] font-black uppercase tracking-wider text-white transition-colors active:scale-95 hover:bg-[#1749D6] disabled:opacity-50"
                      >
                        {savingEdit ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Guardar
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => {
                          setEditingId(null);
                          setEditDescription("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-500 transition-colors active:scale-95 hover:bg-gray-50"
                      >
                        <X className="h-3.5 w-3.5" /> Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {item.description?.trim() || "Descripción no disponible"}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
