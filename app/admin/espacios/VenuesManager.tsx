// app/admin/espacios/VenuesManager.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Fila del listado: solo lo que pinta la tabla. Las URLs de las imágenes
 * se piden al abrir el modal de edición, no en el render de la tabla.
 */
type Venue = {
  id: string;
  name: string;
  capacity: number;
  description: string | null;
  isActive: boolean;
  imageCount: number;
  _count?: { events: number };
};

/** Respuesta completa de GET /api/admin/venues/[id] (para editar). */
type VenueDetail = Venue & { referenceImages: string[] };

function nameKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

const inputClass =
  "w-full bg-white border border-gray-200 rounded-lg px-3.5 py-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 outline-none transition-all duration-200";
const labelClass =
  "block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2";

export default function VenuesManager({
  initialVenues,
}: {
  initialVenues: Venue[];
}) {
  // ---- Listado (hidratado desde el servidor con Prisma) ----
  const [venues, setVenues] = useState<Venue[]>(initialVenues);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // ---- Creación ----
  const [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // ---- Edición ----
  const [editing, setEditing] = useState<VenueDetail | null>(null);
  const [editLoadingId, setEditLoadingId] = useState<string | null>(null);
  const [editImages, setEditImages] = useState<string[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editNameError, setEditNameError] = useState<string | null>(null);

  // ---- Eliminación ----
  const [deleting, setDeleting] = useState<Venue | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // ---- Limpieza de duplicados ----
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [cleanupResult, setCleanupResult] = useState<string | null>(null);

  const fetchVenues = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/venues", { cache: "no-store" });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          data?.error || "No se pudieron cargar los espacios."
        );
      }

      setVenues(Array.isArray(data) ? data : []);
      setListError(null);
    } catch (error) {
      setListError(
        error instanceof Error
          ? error.message
          : "Error de conexión al cargar los espacios."
      );
    } finally {
      setListLoading(false);
    }
  }, []);

  const refreshVenues = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    await fetchVenues();
  }, [fetchVenues]);

  // El aviso de éxito desaparece solo.
  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(null), 4500);
    return () => window.clearTimeout(timer);
  }, [success]);

  // Nombres repetidos que ya existían antes de activar la validación.
  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const venue of venues) {
      const key = nameKey(venue.name);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return new Set(
      [...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key)
    );
  }, [venues]);

  function openCreate() {
    setCreateError(null);
    setNameError(null);
    setCreateOpen(true);
  }

  function closeCreate() {
    if (loading) return;
    setCreateOpen(false);
    setCreateError(null);
    setNameError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setCreateError(null);
    setNameError(null);
    setSuccess(null);

    const form = e.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") ?? "");

    if (venues.some((venue) => nameKey(venue.name) === nameKey(name))) {
      setNameError(
        "Ya existe un espacio con ese nombre. Elige un nombre distinto."
      );
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/admin/venues", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        if (res.status === 409) {
          setNameError(
            data?.error ||
              "Ya existe un espacio con ese nombre. Elige un nombre distinto."
          );
        } else {
          setCreateError(data?.error || "Error al crear el espacio.");
        }
        return;
      }

      form.reset();
      setCreateOpen(false);
      setSuccess("Espacio creado correctamente.");
      await refreshVenues();
    } catch {
      setCreateError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  // El listado solo trae 2 miniaturas; al editar pedimos el detalle completo
  // (con todas las imágenes) para no perder ninguna al guardar.
  const openEdit = useCallback(async (venue: Venue) => {
    setEditLoadingId(venue.id);
    setListError(null);

    try {
      const res = await fetch(`/api/admin/venues/${venue.id}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          data?.error || "No se pudo cargar el espacio para editar."
        );
      }

      const images = Array.isArray(data?.referenceImages)
        ? (data.referenceImages as string[])
        : [];

      setEditing({ ...venue, referenceImages: images });
      setEditImages(images);
      setEditError(null);
      setEditNameError(null);
    } catch (error) {
      setListError(
        error instanceof Error
          ? error.message
          : "No se pudo cargar el espacio para editar."
      );
    } finally {
      setEditLoadingId(null);
    }
  }, []);

  function closeEdit() {
    if (editSaving) return;
    setEditing(null);
    setEditError(null);
    setEditNameError(null);
  }

  async function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;

    setEditSaving(true);
    setEditError(null);
    setEditNameError(null);

    const formData = new FormData(e.currentTarget);
    const name = String(formData.get("name") ?? "");

    // Si el nombre no cambió, permitimos guardar otros campos aunque el
    // registro ya sea un duplicado histórico (se corrige con "Limpiar").
    const nameChanged = nameKey(name) !== nameKey(editing.name);
    const duplicated =
      nameChanged &&
      venues.some(
        (venue) =>
          venue.id !== editing.id && nameKey(venue.name) === nameKey(name)
      );

    if (duplicated) {
      setEditNameError(
        "Ya existe otro espacio con ese nombre. Elige un nombre distinto."
      );
      setEditSaving(false);
      return;
    }

    formData.set("keepImages", JSON.stringify(editImages));

    try {
      const res = await fetch(`/api/admin/venues/${editing.id}`, {
        method: "PATCH",
        body: formData,
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        if (res.status === 409) {
          setEditNameError(
            data?.error || "Ya existe otro espacio con ese nombre."
          );
        } else {
          setEditError(data?.error || "Error al actualizar el espacio.");
        }
        return;
      }

      setEditing(null);
      setSuccess("Espacio actualizado correctamente.");
      await refreshVenues();
    } catch {
      setEditError("Error de conexión con el servidor.");
    } finally {
      setEditSaving(false);
    }
  }

  function openDelete(venue: Venue) {
    setDeleting(venue);
    setDeleteError(null);
  }

  function closeDelete() {
    if (deleteLoading) return;
    setDeleting(null);
    setDeleteError(null);
  }

  async function handleDelete() {
    if (!deleting) return;

    setDeleteLoading(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/admin/venues/${deleting.id}`, {
        method: "DELETE",
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setDeleteError(
          data?.error || "No se pudo eliminar el espacio. Intenta de nuevo."
        );
        return;
      }

      const unlinkedEvents = Number(data?.unlinkedEvents ?? 0);

      setDeleting(null);
      setSuccess(
        unlinkedEvents > 0
          ? `Espacio eliminado. ${unlinkedEvents} ${
              unlinkedEvents === 1 ? "evento quedó" : "eventos quedaron"
            } sin espacio.`
          : "Espacio eliminado correctamente."
      );
      await refreshVenues();
    } catch {
      setDeleteError("Error de conexión con el servidor.");
    } finally {
      setDeleteLoading(false);
    }
  }

  function closeCleanup() {
    if (cleanupLoading) return;
    setCleanupOpen(false);
    setCleanupResult(null);
  }

  async function handleCleanup() {
    setCleanupLoading(true);
    setCleanupResult(null);

    try {
      const res = await fetch("/api/admin/venues/dedupe", { method: "POST" });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          data?.error || "No se pudieron limpiar los duplicados."
        );
      }

      const removed = Number(data?.removed ?? 0);
      const blocked = Array.isArray(data?.blocked) ? data.blocked : [];

      let message =
        removed > 0
          ? `Se eliminaron ${removed} ${
              removed === 1 ? "espacio duplicado" : "espacios duplicados"
            }.`
          : "No había duplicados sin eventos que eliminar.";

      if (blocked.length > 0) {
        message += ` ${blocked.length} ${
          blocked.length === 1 ? "duplicado conserva" : "duplicados conservan"
        } eventos asignados; reasígnalos antes de eliminarlos.`;
      }

      setCleanupResult(message);
      await refreshVenues();
    } catch (error) {
      setCleanupResult(
        error instanceof Error
          ? error.message
          : "Error de conexión con el servidor."
      );
    } finally {
      setCleanupLoading(false);
    }
  }

  return (
    <div className="w-full p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-black text-[#0B1938] uppercase tracking-tight">
            Gestión de Espacios
          </h1>
          <p className="text-sm text-slate-500 mt-1 font-medium">
            Crea, edita y elimina los salones y terrazas donde se realizarán
            los eventos.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/admin"
            className="hidden sm:inline-flex text-xs font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider items-center gap-2 transition-all duration-200"
          >
            Volver al Panel
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BFF] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm hover:bg-[#1749D6] transition-colors"
          >
            <Plus className="w-4 h-4" /> Nuevo espacio
          </button>
        </div>
      </div>

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 mb-4 rounded-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {success}
        </div>
      )}

      {/* ---------------- Tabla de espacios ---------------- */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-100">
          <div>
            <h2 className="text-sm font-display font-black text-[#0B1938] uppercase tracking-tight">
              Espacios registrados
            </h2>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
              {venues.length}{" "}
              {venues.length === 1 ? "espacio en total" : "espacios en total"}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {duplicateNames.size > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCleanupResult(null);
                  setCleanupOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 hover:text-amber-800 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Limpiar duplicados ({duplicateNames.size})
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshVenues()}
              disabled={listLoading}
              className="text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-[#1D5BFF] disabled:opacity-50 transition-colors"
            >
              Actualizar
            </button>
          </div>
        </div>

        {listError && (
          <div className="m-4 bg-red-50 border border-red-200 text-red-600 p-3 rounded-xl text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {listError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-slate-50 border-b border-gray-100">
              <tr className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="px-4 py-2.5">Nombre</th>
                <th className="px-4 py-2.5 w-[110px]">Capacidad</th>
                <th className="px-4 py-2.5">Descripción</th>
                <th className="px-4 py-2.5 w-[90px] text-center">Imágenes</th>
                <th className="px-4 py-2.5 w-[100px]">Estado</th>
                <th className="px-4 py-2.5 w-[70px] text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {listLoading && venues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin" /> Cargando
                      espacios...
                    </span>
                  </td>
                </tr>
              ) : venues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <ImageOff className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-500">
                      Aún no hay espacios registrados.
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Crea el primero con el botón «Nuevo espacio».
                    </p>
                  </td>
                </tr>
              ) : (
                venues.map((venue) => {
                  const imageCount = venue.imageCount ?? 0;
                  const isDuplicate = duplicateNames.has(nameKey(venue.name));

                  return (
                    <tr
                      key={venue.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-4 py-2.5 align-middle">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#0B1938]">
                            {venue.name}
                          </span>
                          {isDuplicate && (
                            <span
                              title="Hay más de un espacio con este nombre"
                              className="text-[9px] font-black uppercase tracking-wider bg-amber-50 border border-amber-200 text-amber-700 px-1.5 py-0.5 rounded"
                            >
                              Duplicado
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                          {venue._count?.events
                            ? `${venue._count.events} ${
                                venue._count.events === 1
                                  ? "evento asignado"
                                  : "eventos asignados"
                              }`
                            : "Sin eventos asignados"}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 align-middle">
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {venue.capacity}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle">
                        {venue.description ? (
                          <p
                            className="max-w-[340px] truncate text-xs text-slate-500"
                            title={venue.description}
                          >
                            {venue.description}
                          </p>
                        ) : (
                          <span className="text-xs text-slate-300">
                            Sin descripción
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 align-middle text-center">
                        <span
                          title={
                            imageCount > 0
                              ? `${imageCount} ${
                                  imageCount === 1 ? "imagen" : "imágenes"
                                }`
                              : "Sin imágenes"
                          }
                          aria-label={
                            imageCount > 0
                              ? `${imageCount} ${
                                  imageCount === 1 ? "imagen" : "imágenes"
                                }`
                              : "Sin imágenes"
                          }
                          className="inline-flex items-center justify-center"
                        >
                          {imageCount > 0 ? (
                            <ImageIcon className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <ImageOff className="w-4 h-4 text-slate-300" />
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                            venue.isActive ? "text-emerald-700" : "text-slate-500"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              venue.isActive ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          {venue.isActive ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            aria-label={`Acciones para ${venue.name}`}
                            title="Acciones"
                            disabled={editLoadingId === venue.id}
                            className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/30 disabled:opacity-50"
                          >
                            {editLoadingId === venue.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <MoreVertical className="w-4 h-4" />
                            )}
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            sideOffset={6}
                            className="!w-40 !bg-white !text-[#0B1938] border border-gray-200 !ring-0 shadow-lg"
                          >
                            <DropdownMenuItem
                              onClick={() => void openEdit(venue)}
                              className="cursor-pointer gap-2 px-2.5 py-2 text-sm !text-slate-600 hover:!bg-slate-50 focus:!bg-slate-50 focus:!text-[#1D5BFF]"
                            >
                              <Pencil className="w-4 h-4" /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => openDelete(venue)}
                              className="cursor-pointer gap-2 px-2.5 py-2 text-sm !text-red-600 hover:!bg-red-50 focus:!bg-red-50 focus:!text-red-600"
                            >
                              <Trash2 className="w-4 h-4" /> Eliminar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------------- Modal de creación ---------------- */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-start sm:items-center justify-center bg-black/40 p-4 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCreate();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-venue-title"
            className="bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-xl my-8"
          >
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-gray-100">
              <div>
                <h3
                  id="create-venue-title"
                  className="text-lg font-display font-black text-[#0B1938] uppercase tracking-tight"
                >
                  Nuevo espacio
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  El nombre debe ser único para evitar duplicados.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreate}
                disabled={loading}
                aria-label="Cerrar"
                className="text-slate-400 hover:text-slate-700 transition-colors p-1 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {createError && (
                <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-xl text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label htmlFor="venue-name" className={labelClass}>
                  Nombre del Espacio
                </label>
                <input
                  id="venue-name"
                  name="name"
                  required
                  maxLength={120}
                  placeholder="Ej: Salón Los Uros"
                  className={`${inputClass} ${
                    nameError ? "border-red-300 ring-2 ring-red-100" : ""
                  }`}
                />
                {nameError && (
                  <p className="text-[11px] font-bold text-red-600 mt-2">
                    {nameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="venue-capacity" className={labelClass}>
                  Capacidad Total
                </label>
                <input
                  id="venue-capacity"
                  name="capacity"
                  type="number"
                  min={1}
                  required
                  placeholder="Ej: 200"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="venue-description" className={labelClass}>
                  Descripción (Opcional)
                </label>
                <textarea
                  id="venue-description"
                  name="description"
                  rows={3}
                  maxLength={1000}
                  placeholder="Detalles del espacio..."
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="venue-images" className={labelClass}>
                  <span className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4" /> Imágenes de Referencia
                  </span>
                </label>
                <input
                  id="venue-images"
                  name="images"
                  type="file"
                  accept="image/*"
                  multiple
                  className="w-full bg-white border border-gray-200 rounded-lg px-4 py-3 text-slate-600 focus:border-[#1D5BFF] outline-none file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-bold file:bg-[#1D5BFF] file:text-white hover:file:bg-[#1749D6] file:transition-all duration-200 file:cursor-pointer"
                />
                <p className="text-[10px] text-slate-400 mt-2">
                  Sube fotos del salón vacío o decorado (máx. 5 MB por imagen).
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeCreate}
                  disabled={loading}
                  className="px-5 py-3 rounded-xl border border-gray-200 text-xs font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-3 rounded-xl bg-[#1D5BFF] hover:bg-[#1749D6] text-white text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  {loading ? "Guardando..." : "Crear Espacio"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- Modal de edición ---------------- */}
      {editing && (
        <div
          className="fixed inset-0 z-[120] flex items-start sm:items-center justify-center bg-black/40 p-4 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEdit();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-venue-title"
            className="bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-2xl my-8"
          >
            <div className="flex items-start justify-between gap-4 p-5 border-b border-gray-100">
              <div>
                <h3
                  id="edit-venue-title"
                  className="text-lg font-display font-black text-[#0B1938] uppercase tracking-tight"
                >
                  Editar espacio
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  {editing.name}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEdit}
                disabled={editSaving}
                aria-label="Cerrar"
                className="text-slate-400 hover:text-slate-700 transition-colors p-1 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-5">
              {editError && (
                <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-xl text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="edit-venue-name" className={labelClass}>
                    Nombre
                  </label>
                  <input
                    id="edit-venue-name"
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={editing.name}
                    className={`${inputClass} ${
                      editNameError ? "border-red-300 ring-2 ring-red-100" : ""
                    }`}
                  />
                  {editNameError && (
                    <p className="text-[11px] font-bold text-red-600 mt-2">
                      {editNameError}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="edit-venue-capacity" className={labelClass}>
                    Capacidad
                  </label>
                  <input
                    id="edit-venue-capacity"
                    name="capacity"
                    type="number"
                    min={1}
                    required
                    defaultValue={editing.capacity}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-venue-description" className={labelClass}>
                  Descripción
                </label>
                <textarea
                  id="edit-venue-description"
                  name="description"
                  rows={3}
                  maxLength={1000}
                  defaultValue={editing.description ?? ""}
                  className={inputClass}
                />
              </div>

              <div>
                <span className={labelClass}>Imágenes actuales</span>
                {editImages.length > 0 ? (
                  <div className="flex flex-wrap gap-2.5 mb-3">
                    {editImages.map((url, index) => (
                      <div
                        key={`${url}-${index}`}
                        className="relative h-16 w-16 rounded-lg overflow-hidden border border-gray-200"
                      >
                        <Image
                          src={url}
                          alt="Imagen del espacio"
                          width={64}
                          height={64}
                          sizes="64px"
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditImages((prev) =>
                              prev.filter((_, itemIndex) => itemIndex !== index)
                            )
                          }
                          aria-label="Quitar imagen"
                          title="Quitar imagen"
                          className="absolute right-0.5 top-0.5 rounded-md bg-black/60 hover:bg-red-600 text-white p-0.5 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 mb-3">
                    El espacio no tiene imágenes. Puedes subir nuevas.
                  </p>
                )}

                <input
                  name="images"
                  type="file"
                  accept="image/*"
                  multiple
                  className="w-full bg-white border border-gray-200 rounded-lg px-4 py-3 text-slate-600 focus:border-[#1D5BFF] outline-none file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-bold file:bg-[#1D5BFF] file:text-white hover:file:bg-[#1749D6] file:transition-all duration-200 file:cursor-pointer"
                />
                <p className="text-[10px] text-slate-400 mt-2">
                  Las imágenes nuevas se agregan a las actuales (máx. 5 MB por
                  imagen).
                </p>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  name="isActive"
                  value="true"
                  defaultChecked={editing.isActive}
                  className="h-4 w-4 rounded border-gray-300 text-[#1D5BFF] focus:ring-[#1D5BFF]"
                />
                Espacio activo (visible en el selector de eventos)
              </label>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeEdit}
                  disabled={editSaving}
                  className="px-5 py-3 rounded-xl border border-gray-200 text-xs font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-3 rounded-xl bg-[#1D5BFF] hover:bg-[#1749D6] text-white text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {editSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editSaving ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- Modal de eliminación ---------------- */}
      {deleting && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDelete();
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-venue-title"
            className="bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-md p-6"
          >
            <div className="flex items-start justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="bg-red-50 border border-red-200 p-2.5 rounded-xl">
                  <Trash2 className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h3
                    id="delete-venue-title"
                    className="text-lg font-display font-black text-[#0B1938] uppercase tracking-tight"
                  >
                    Eliminar espacio
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    Esta acción no se puede deshacer
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDelete}
                disabled={deleteLoading}
                aria-label="Cerrar"
                className="text-slate-400 hover:text-slate-700 transition-colors p-1 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              ¿Estás seguro de que quieres eliminar{" "}
              <strong className="text-[#0B1938]">{deleting.name}</strong>?
            </p>

            {deleting._count?.events ? (
              <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
                Este espacio tiene{" "}
                <strong>
                  {deleting._count.events}{" "}
                  {deleting._count.events === 1
                    ? "evento asignado"
                    : "eventos asignados"}
                </strong>
                . Si lo eliminas,{" "}
                {deleting._count.events === 1
                  ? "ese evento quedará"
                  : "esos eventos quedarán"}{" "}
                sin espacio hasta que les asignes uno nuevo. ¿Deseas continuar?
              </p>
            ) : null}

            {deleteError && (
              <div className="mt-4 bg-red-50 border border-red-200 text-red-600 p-3 rounded-xl text-xs font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={closeDelete}
                disabled={deleteLoading}
                className="px-5 py-3 rounded-xl border border-gray-200 text-xs font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleteLoading}
                className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {deleteLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {deleteLoading ? "Eliminando..." : "Sí, eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Modal de limpieza de duplicados ---------------- */}
      {cleanupOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCleanup();
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cleanup-venues-title"
            className="bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-md p-6"
          >
            <div className="flex items-start justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
                  <Sparkles className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h3
                    id="cleanup-venues-title"
                    className="text-lg font-display font-black text-[#0B1938] uppercase tracking-tight"
                  >
                    Limpiar duplicados
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    {duplicateNames.size}{" "}
                    {duplicateNames.size === 1
                      ? "nombre repetido"
                      : "nombres repetidos"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCleanup}
                disabled={cleanupLoading}
                aria-label="Cerrar"
                className="text-slate-400 hover:text-slate-700 transition-colors p-1 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Se conservará <strong>un espacio por nombre</strong> (el que tenga
              más eventos asignados) y se eliminarán los duplicados que no
              tengan eventos. Los que sí tengan eventos no se tocarán.
            </p>

            {cleanupResult && (
              <div className="mt-4 bg-slate-50 border border-slate-200 text-slate-700 p-3 rounded-xl text-xs font-semibold leading-relaxed">
                {cleanupResult}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={closeCleanup}
                disabled={cleanupLoading}
                className="px-5 py-3 rounded-xl border border-gray-200 text-xs font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                {cleanupResult ? "Cerrar" : "Cancelar"}
              </button>
              {!cleanupResult && (
                <button
                  type="button"
                  onClick={() => void handleCleanup()}
                  disabled={cleanupLoading}
                  className="px-5 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {cleanupLoading && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  {cleanupLoading ? "Limpiando..." : "Sí, limpiar"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
