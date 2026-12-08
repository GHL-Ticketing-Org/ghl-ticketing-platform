// components/admin/EventForm.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Plus,
  Trash2,
  ImageIcon,
  MapPin,
  Calendar,
  Ticket,
  Package,
  Star,
  Utensils,
  Coffee,
  Wine,
  CakeSlice,
  Pizza,
  Gift,
  X,
  Info,
  Layers,
  BarChart3,
  Loader2,
  Wallet,
  ShieldCheck,
  ClipboardCheck,
  Pencil,
  Check,
} from "lucide-react";
import {
  toPeruDateInput,
  toPeruDateTimeLocal,
} from "@/lib/dates";
import { resolveCategoryLabel } from "@/lib/category-labels";

// Función para asignar iconos según categoría
const getCategoryIcon = (category: string) => {
  const cat = category.toUpperCase();
  if (
    cat.includes("BEBIDA") ||
    cat.includes("COCTEL") ||
    cat.includes("VINO") ||
    cat.includes("ESTACION_BEBIDAS")
  )
    return <Wine className="w-5 h-5 text-[#0F4C81]" />;
  if (
    cat.includes("POSTRE") ||
    cat.includes("CAFE") ||
    cat.includes("ESTACION_POSTRES")
  )
    return <CakeSlice className="w-5 h-5 text-[#0F4C81]" />;
  if (
    cat.includes("ENTRADA") ||
    cat.includes("FONDO") ||
    cat.includes("PLATO") ||
    cat.includes("MENU") ||
    cat.includes("ESTACION_FONDOS") ||
    cat.includes("ESTACION_PACHAMANCA")
  )
    return <Utensils className="w-5 h-5 text-[#0F4C81]" />;
  if (cat.includes("SNACK") || cat.includes("PIZZA"))
    return <Pizza className="w-5 h-5 text-[#0F4C81]" />;
  if (cat.includes("ADDON") || cat.includes("EXTRA") || cat.includes("REGALO"))
    return <Gift className="w-5 h-5 text-[#0F4C81]" />;
  return <Coffee className="w-5 h-5 text-[#0F4C81]" />;
};

const SYSTEM_CATEGORIES = [
  { id: "ENTRADA", label: "Entradas" },
  { id: "FONDO", label: "Estación de Fondos" },
  { id: "POSTRE", label: "Estación de Postres" },
  { id: "BEBIDA", label: "Estación de Bebidas" },
  { id: "COCTEL", label: "Estación de Cócteles" },
  { id: "SNACK", label: "Estación de Snacks" },
  { id: "ESTACION_FONDOS", label: "Estación de Fondos" },
  { id: "ESTACION_POSTRES", label: "Estación de Postres" },
  { id: "ESTACION_PACHAMANCA", label: "Estación de Pachamanca" },
  { id: "ESTACION_BEBIDAS", label: "Estación de Bebidas" },
  { id: "ADDON", label: "Extras / Cotillón / Sorpresas" },
];

const SYSTEM_CATEGORY_IDS = new Set(SYSTEM_CATEGORIES.map((item) => item.id));

/**
 * Marcador persistido para productos que quedaron sin estación después de
 * eliminar su categoría. Evita que la web pública vuelva a agruparlos en la
 * categoría por defecto del catálogo.
 */
const NO_CATEGORY = "SIN_CATEGORIA";

const IMAGE_HELP =
  "Recomendado: 1920x1080 px (Horizontal) o 1080x1920 px (Vertical). Formato .WEBP para optimizar peso.";

export type EventFormZone = {
  id?: string;
  name: string;
  description?: string | null;
  price: string | number;
  capacity: string | number;
  soldCount?: number;
  type: string;
  prices: { label: string; price: string }[] | null;
  presalePrice?: string | number | null;
  presaleEndsAt?: string | null;
  isCollaboratorOnly?: boolean;
  collaboratorPrice?: string | number | null;
  includedItems: { name: string; description: string }[] | null;
};

export type EventFormProduct = {
  catalogItemId: string;
  customPrice: string | number;
  collaboratorPrice?: string | number | null;
  stock?: string | number | null;
  section?: string | null;
  customName?: string | null;
  customDescription?: string | null;
  /** Datos del catálogo global, usados como valor por defecto. */
  catalogName?: string | null;
  catalogDescription?: string | null;
};

export type EventFormInitialData = {
  id: string;
  title: string;
  slug: string;
  prefix: string | null;
  collaboratorCode?: string | null;
  hasCollaboratorCode?: boolean;
  discountCode?: string | null;
  hasPublicDiscountCode?: boolean;
  discountType?: string | null;
  discountValue?: string | number | null;
  discountAppliesTo?: string | null;
  description: string;
  type: string;
  accessModel: string;
  status: string;
  startsAt: string;
  endsAt: string;
  isRecurring: boolean;
  recurringDays: string | null;
  startTime: string | null;
  endTime: string | null;
  maxCapacity: number;
  /** Entradas ya vendidas (suma de soldCount de las zonas). */
  soldTickets?: number;
  venueId: string | null;
  /** Nombre del venue asignado (para mostrarlo aunque esté inactivo). */
  venueName?: string | null;
  bannerImage: string | null;
  posterImage: string | null;
  seatingMapImage: string | null;
  artists: string | null;
  showTime: string | null;
  doorsOpen: string | null;
  locationDetails: string | null;
  rulesText: string | null;
  paymentInfo: string | null;
  termsText: string | null;
  termsAndConditions: string | null;
  badge: string | null;
  earlyPassInfo: string | null;
  earlyPassPrice: number | null;
  organizerInfo: string | null;
  allowFullPayment: boolean;
  allowCustomPayment: boolean;
  minCustomPaymentPercent: number;
  allowSplitPayment: boolean;
  allowPayAtEvent: boolean;
  requireSecurityScan: boolean;
  requireAccountingValidation: boolean;
  zones: EventFormZone[];
  products: EventFormProduct[];
  inventories?: { category: string; stock: number }[];
  /** Categorías/estaciones propias creadas para el evento. */
  customCategories?: string[];
  /** Etiquetas personalizadas para categorías (clave → nombre visible). */
  categoryLabels?: Record<string, string>;
};

export type ReservationSummary = {
  totalOrders: number;
  byStatus: Record<string, number>;
  revenue: number;
  tickets: number;
  attendees: number;
};

type Props = {
  mode: "create" | "edit";
  initialData?: EventFormInitialData;
  reservationSummary?: ReservationSummary;
};

const EMPTY_ZONE: EventFormZone = {
  name: "",
  description: "",
  price: "",
  capacity: "",
  type: "ZONA",
  prices: [],
  presalePrice: "",
  presaleEndsAt: "",
  isCollaboratorOnly: false,
  collaboratorPrice: "",
  includedItems: [],
};

/** Convierte una fecha ISO a un valor aceptado por <input type="datetime-local">. */
function toDateTimeLocal(value?: string | null): string {
  return toPeruDateTimeLocal(value);
}

/** Convierte una fecha ISO a un valor aceptado por <input type="date">. */
function toDateInput(value?: string | null): string {
  return toPeruDateInput(value);
}

/** Devuelve true cuando el campo de stock es un cero explícito (no vacío). */
function isZeroStock(value?: string | number | null): boolean {
  if (value === null || value === undefined) return false;
  const text = String(value).trim();
  if (text === "") return false;
  return Number(text) <= 0;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/gi, "n")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendientes",
  AWAITING_CONFIRMATION: "Por confirmar",
  PENDING_BALANCE: "Por falta de pago (saldo)",
  PAID: "Pagadas",
  FAILED: "Fallidas",
  REFUNDED: "Reembolsadas",
  CANCELLED: "Canceladas",
  EXPIRED: "Expiradas",
};

export default function EventForm({ mode, initialData, reservationSummary }: Props) {
  const router = useRouter();
  const isEdit = mode === "edit";
  const initialMaxCapacity = initialData?.maxCapacity ?? 0;
  const soldTickets = initialData?.soldTickets ?? 0;
  // La web marca agotado cuando todas las zonas alcanzaron su capacidad,
  // incluso si el aforo global todavía muestra un número mayor. El Admin
  // debe reflejar exactamente esa misma regla para evitar desfases.
  const zonesSoldOut =
    (initialData?.zones?.length ?? 0) > 0 &&
    (initialData?.zones ?? []).every(
      (zone) =>
        (Number(zone.capacity) || 0) <= (Number(zone.soldCount) || 0)
    );
  // Evento agotado: estado manual SOLD_OUT, ventas que alcanzaron el aforo
  // global o todas las zonas llenas.
  const isSoldOut =
    isEdit &&
    (initialData?.status === "SOLD_OUT" ||
      zonesSoldOut ||
      (initialMaxCapacity > 0 && soldTickets >= initialMaxCapacity));

  const [loading, setLoading] = useState(false);
  const [enablingSeats, setEnablingSeats] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [venues, setVenues] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);

  // ── Información básica ────────────────────────────────────
  const [title, setTitle] = useState(initialData?.title ?? "");
  const [slug, setSlug] = useState(initialData?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [venueId, setVenueId] = useState(initialData?.venueId ?? "");
  const [isRecurring, setIsRecurring] = useState(initialData?.isRecurring ?? false);

  // ── Fechas ────────────────────────────────────────────────
  const [startsAt, setStartsAt] = useState(toDateTimeLocal(initialData?.startsAt));
  const [endsAt, setEndsAt] = useState(toDateTimeLocal(initialData?.endsAt));
  const [startDate, setStartDate] = useState(toDateInput(initialData?.startsAt));
  const [endDate, setEndDate] = useState(toDateInput(initialData?.endsAt));
  const [startTime, setStartTime] = useState(initialData?.startTime ?? "");
  const [endTime, setEndTime] = useState(initialData?.endTime ?? "");

  // ── Reglas de pago y acceso ────────────────────────────────
  const [allowFullPayment, setAllowFullPayment] = useState(
    initialData?.allowFullPayment ?? true
  );
  const [allowCustomPayment, setAllowCustomPayment] = useState(
    initialData?.allowCustomPayment ?? true
  );
  const [minCustomPaymentPercent, setMinCustomPaymentPercent] = useState(
    String(initialData?.minCustomPaymentPercent ?? 20)
  );
  const [allowSplitPayment, setAllowSplitPayment] = useState(
    initialData?.allowSplitPayment ?? false
  );
  const [allowPayAtEvent, setAllowPayAtEvent] = useState(
    initialData?.allowPayAtEvent ?? false
  );
  const [requireSecurityScan, setRequireSecurityScan] = useState(
    initialData?.requireSecurityScan ?? true
  );
  const [requireAccountingValidation, setRequireAccountingValidation] =
    useState(initialData?.requireAccountingValidation ?? true);

  // Interruptores de códigos: si están apagados, el campo no se muestra
  // en el checkout ni el backend procesa el código.
  const [hasCollaboratorCode, setHasCollaboratorCode] = useState(
    initialData?.hasCollaboratorCode ??
      Boolean(initialData?.collaboratorCode?.trim())
  );
  const [hasPublicDiscountCode, setHasPublicDiscountCode] = useState(
    initialData?.hasPublicDiscountCode ??
      Boolean(initialData?.discountCode?.trim())
  );

  // ── Zonas y productos ─────────────────────────────────────
  const [zonas, setZonas] = useState<EventFormZone[]>(() => {
    if (!initialData?.zones?.length) return [{ ...EMPTY_ZONE }];
    return initialData.zones.map((zone) => ({
      ...zone,
      presaleEndsAt: zone.presaleEndsAt ? toDateTimeLocal(zone.presaleEndsAt) : "",
    }));
  });

  type SelectedProduct = {
    price: string;
    collaboratorPrice: string;
    stock: string;
    section: string;
    name: string;
    description: string;
  };

  const [selectedProducts, setSelectedProducts] = useState<
    Record<string, SelectedProduct>
  >(() => {
    const map: Record<string, SelectedProduct> = {};
    (initialData?.products ?? []).forEach((product) => {
      map[product.catalogItemId] = {
        price: String(product.customPrice ?? ""),
        collaboratorPrice:
          product.collaboratorPrice === null ||
          product.collaboratorPrice === undefined
            ? ""
            : String(product.collaboratorPrice),
        stock:
          product.stock === null || product.stock === undefined
            ? ""
            : String(product.stock),
        section: product.section ?? "",
        name: product.customName ?? product.catalogName ?? "",
        description:
          product.customDescription ?? product.catalogDescription ?? "",
      };
    });
    return map;
  });

  const [inventory, setInventory] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    (initialData?.inventories ?? []).forEach((item) => {
      map[item.category] = String(item.stock);
    });
    return map;
  });

  const [productCategories, setProductCategories] = useState<string[]>(() => {
    const sections = new Set<string>(
      (initialData?.customCategories ?? []).filter(
        (category) => !SYSTEM_CATEGORY_IDS.has(category)
      )
    );
    (initialData?.products ?? []).forEach((product) => {
      // Las secciones del sistema no se duplican como categorías propias.
      if (product.section && !SYSTEM_CATEGORY_IDS.has(product.section)) {
        sections.add(product.section);
      }
    });
    return Array.from(sections);
  });
  const [categoryLabels, setCategoryLabels] = useState<Record<string, string>>(
    () => ({ ...(initialData?.categoryLabels ?? {}) })
  );
  const [editingCategory, setEditingCategory] = useState<{
    key: string;
    value: string;
    kind: "system" | "custom";
  } | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const [pendingDeleteProduct, setPendingDeleteProduct] = useState<
    string | null
  >(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(
    null
  );
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<
    string | null
  >(null);
  // Producto abierto en el modal de edición (datos base del catálogo).
  const [editingProduct, setEditingProduct] = useState<{
    id: string;
    name: string;
    basePrice: string | number;
  } | null>(null);

  // ── Imágenes ──────────────────────────────────────────────
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [mapFile, setMapFile] = useState<File | null>(null);
  const bannerUrl = initialData?.bannerImage ?? "";
  const posterUrl = initialData?.posterImage ?? "";
  const mapUrl = initialData?.seatingMapImage ?? "";

  // ── Producto nuevo inline ─────────────────────────────────
  const [newProductForm, setNewProductForm] = useState<{
    isOpen: boolean;
    category: string;
    name: string;
    price: string;
    description: string;
  }>({ isOpen: false, category: "", name: "", price: "", description: "" });

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [capacityModalOpen, setCapacityModalOpen] = useState(false);
  const [addedCapacity, setAddedCapacity] = useState("50");
  const [stockModal, setStockModal] = useState<{
    targetType: "CATEGORY" | "PRODUCT";
    category?: string;
    productId?: string;
    catalogItemId?: string;
    label: string;
  } | null>(null);
  const [addedStock, setAddedStock] = useState("20");
  const [addingStock, setAddingStock] = useState(false);

  useEffect(() => {
    fetch("/api/admin/venues/list")
      .then((r) => r.json())
      .then(setVenues)
      .catch(console.error);
    fetchCatalog();
  }, []);

  function fetchCatalog() {
    fetch("/api/admin/catalog/list")
      .then((r) => r.json())
      .then(setCatalogItems)
      .catch(console.error);
  }

  const groupedCatalogItems = useMemo(
    () =>
      catalogItems.reduce((acc, item) => {
        const category = item.category || "OTROS";
        if (!acc[category]) acc[category] = [];
        acc[category].push(item);
        return acc;
      }, {} as Record<string, any[]>),
    [catalogItems]
  );

  // Categorías/estaciones con inventario configurable: las personalizadas del
  // evento más las categorías de sistema de los productos seleccionados.
  const inventoryCategories = useMemo(() => {
    const set = new Set<string>(productCategories);
    Object.keys(selectedProducts).forEach((id) => {
      const item = catalogItems.find((catalog: any) => catalog.id === id);
      if (item?.category) set.add(String(item.category));
      const section = selectedProducts[id]?.section;
      if (section && section !== NO_CATEGORY) set.add(section);
    });
    return Array.from(set);
  }, [productCategories, selectedProducts, catalogItems]);

  // Opciones de estación para cada producto: categorías del sistema
  // (con su etiqueta personalizada) + categorías propias del evento.
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    SYSTEM_CATEGORIES.forEach((category) => {
      map.set(
        category.id,
        categoryLabels[category.id]?.trim() || category.label
      );
    });
    productCategories.forEach((category) => {
      map.set(category, categoryLabels[category]?.trim() || category);
    });
    return Array.from(map.entries());
  }, [productCategories, categoryLabels]);

  const pendingDeleteCategoryLabel = pendingDeleteCategory
    ? resolveCategoryLabel(pendingDeleteCategory, categoryLabels)
    : "";
  const pendingDeleteCategoryCount = pendingDeleteCategory
    ? Object.values(selectedProducts).filter(
        (product) => product.section === pendingDeleteCategory
      ).length
    : 0;

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugTouched) setSlug(slugify(value));
  };

  const handleCreateNewProduct = async () => {
    if (!newProductForm.name || !newProductForm.price) return;
    try {
      const res = await fetch("/api/admin/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProductForm.name,
          category: newProductForm.category,
          basePrice: parseFloat(newProductForm.price),
          description: newProductForm.description.trim(),
        }),
      });
      if (res.ok) {
        await fetchCatalog();
        setNewProductForm({
          isOpen: false,
          category: "",
          name: "",
          price: "",
          description: "",
        });
        toast.success("Producto creado", {
          description: "Ya puedes seleccionarlo para este evento.",
        });
      } else {
        toast.error("No se pudo crear el producto.");
      }
    } catch {
      toast.error("Error de conexión al crear el producto.");
    }
  };

  const handleAddZona = () => setZonas((prev) => [...prev, { ...EMPTY_ZONE }]);
  const handleRemoveZona = (index: number) =>
    setZonas((prev) => prev.filter((_, i) => i !== index));

  const handleZonaChange = (index: number, field: string, value: any) => {
    setZonas((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const addPriceTier = (zonaIndex: number) => {
    setZonas((prev) => {
      const next = [...prev];
      next[zonaIndex] = {
        ...next[zonaIndex],
        prices: [...(next[zonaIndex].prices ?? []), { label: "", price: "" }],
      };
      return next;
    });
  };

  const removePriceTier = (zonaIndex: number, priceIndex: number) => {
    setZonas((prev) => {
      const next = [...prev];
      next[zonaIndex] = {
        ...next[zonaIndex],
        prices: (next[zonaIndex].prices ?? []).filter(
          (_, i) => i !== priceIndex
        ),
      };
      return next;
    });
  };

  const handlePriceTierChange = (
    zonaIndex: number,
    priceIndex: number,
    field: string,
    value: string
  ) => {
    setZonas((prev) => {
      const next = [...prev];
      const prices = [...(next[zonaIndex].prices ?? [])];
      prices[priceIndex] = { ...prices[priceIndex], [field]: value };
      next[zonaIndex] = { ...next[zonaIndex], prices };
      return next;
    });
  };

  const addIncludedItem = (zonaIndex: number) => {
    setZonas((prev) => {
      const next = [...prev];
      next[zonaIndex] = {
        ...next[zonaIndex],
        includedItems: [
          ...(next[zonaIndex].includedItems ?? []),
          { name: "", description: "" },
        ],
      };
      return next;
    });
  };

  const removeIncludedItem = (zonaIndex: number, itemIndex: number) => {
    setZonas((prev) => {
      const next = [...prev];
      next[zonaIndex] = {
        ...next[zonaIndex],
        includedItems: (next[zonaIndex].includedItems ?? []).filter(
          (_, i) => i !== itemIndex
        ),
      };
      return next;
    });
  };

  const handleIncludedItemChange = (
    zonaIndex: number,
    itemIndex: number,
    field: string,
    value: string
  ) => {
    setZonas((prev) => {
      const next = [...prev];
      const items = [...(next[zonaIndex].includedItems ?? [])];
      items[itemIndex] = { ...items[itemIndex], [field]: value };
      next[zonaIndex] = { ...next[zonaIndex], includedItems: items };
      return next;
    });
  };

  const toggleProduct = (item: {
    id: string;
    basePrice: number | string;
    name: string;
    description?: string | null;
  }) => {
    setSelectedProducts((prev) => {
      const next = { ...prev };
      if (next[item.id] !== undefined) {
        delete next[item.id];
      } else {
        next[item.id] = {
          price: String(item.basePrice ?? ""),
          collaboratorPrice: "",
          stock: "",
          section: "",
          name: item.name ?? "",
          description: item.description ?? "",
        };
      }
      return next;
    });
  };

  const handleProductPriceChange = (id: string, price: string) => {
    setSelectedProducts((prev) => ({
      ...prev,
      [id]: { ...prev[id], price },
    }));
  };

  const handleProductCollaboratorPriceChange = (id: string, price: string) => {
    setSelectedProducts((prev) => ({
      ...prev,
      [id]: { ...prev[id], collaboratorPrice: price },
    }));
  };

  const handleProductStockChange = (id: string, stock: string) => {
    setSelectedProducts((prev) => ({
      ...prev,
      [id]: { ...prev[id], stock },
    }));
  };

  const handleProductSectionChange = (id: string, section: string) => {
    setSelectedProducts((prev) => ({
      ...prev,
      [id]: { ...prev[id], section },
    }));
  };

  const handleProductNameChange = (id: string, name: string) => {
    setSelectedProducts((prev) => ({
      ...prev,
      [id]: { ...prev[id], name },
    }));
  };

  const handleProductDescriptionChange = (id: string, description: string) => {
    setSelectedProducts((prev) => ({
      ...prev,
      [id]: { ...prev[id], description },
    }));
  };

  const removeProductFromEvent = async (id: string) => {
    const isPersisted = (initialData?.products ?? []).some(
      (product) => product.catalogItemId === id
    );

    // Si el producto ya existe en la BD, lo desactivamos de inmediato para
    // que desaparezca de la web sin esperar a guardar el resto del evento.
    if (isEdit && initialData?.id && isPersisted) {
      setDeletingProductId(id);
      try {
        const res = await fetch("/api/admin/events/products", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: initialData.id,
            catalogItemId: id,
          }),
        });
        const data = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(
            data?.error || "No se pudo quitar el producto del evento."
          );
        }
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo quitar el producto del evento."
        );
        setDeletingProductId(null);
        return;
      }
      setDeletingProductId(null);
    }

    setSelectedProducts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setPendingDeleteProduct(null);
    toast.success("Producto quitado del evento.", {
      description: isPersisted
        ? "La página pública ya no lo muestra."
        : "Guarda los cambios para aplicarlo en la web pública.",
    });
  };

  const handleAddCategory = () => {
    const clean = newCategory.trim().replace(/\s+/g, " ");
    if (!clean) return;

    const alreadyExists =
      productCategories.some(
        (item) => item.toLowerCase() === clean.toLowerCase()
      ) ||
      SYSTEM_CATEGORIES.some(
        (item) =>
          item.id.toLowerCase() === clean.toLowerCase() ||
          item.label.toLowerCase() === clean.toLowerCase()
      );

    if (alreadyExists) {
      toast.error("Esa categoría ya existe.");
      return;
    }

    setProductCategories((prev) => [...prev, clean]);
    setNewCategory("");
    toast.success("Categoría creada.", {
      description: "Recuerda guardar el evento para conservarla.",
    });
  };

  const handleRemoveCategory = (category: string) => {
    setProductCategories((prev) => prev.filter((item) => item !== category));
    setInventory((prev) => {
      const next = { ...prev };
      delete next[category];
      return next;
    });
    setCategoryLabels((prev) => {
      if (!(category in prev)) return prev;
      const next = { ...prev };
      delete next[category];
      return next;
    });
    setSelectedProducts((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((id) => {
        if (next[id].section === category) {
          next[id] = { ...next[id], section: NO_CATEGORY };
        }
      });
      return next;
    });
    setEditingCategory((current) =>
      current?.key === category ? null : current
    );
  };

  /**
   * Elimina una estación propia del evento conservando todos sus productos:
   * los que estaban asignados a ella pasan a «Sin categoría».
   */
  const confirmRemoveCategory = () => {
    if (!pendingDeleteCategory) return;
    handleRemoveCategory(pendingDeleteCategory);
    setPendingDeleteCategory(null);
    toast.success("Categoría eliminada.", {
      description:
        "Sus productos se mantienen en el evento, ahora como «Sin categoría». Guarda los cambios para verlos en la web pública.",
    });
  };

  const startEditCategory = (
    key: string,
    currentLabel: string,
    kind: "system" | "custom"
  ) => {
    setEditingCategory({ key, value: currentLabel, kind });
  };

  const cancelEditCategory = () => setEditingCategory(null);

  const commitEditCategory = () => {
    if (!editingCategory) return;

    const { key, value, kind } = editingCategory;
    const clean = value.trim().replace(/\s+/g, " ");
    if (!clean) {
      toast.error("El nombre de la categoría no puede estar vacío.");
      return;
    }

    if (kind === "custom") {
      // La categoría propia usa su nombre como clave: renombramos también
      // las secciones de los productos y el inventario del evento.
      if (clean !== key) {
        if (
          productCategories.some(
            (item) =>
              item !== key && item.toLowerCase() === clean.toLowerCase()
          )
        ) {
          toast.error("Ya existe una categoría con ese nombre.");
          return;
        }

        setProductCategories((prev) =>
          prev.map((item) => (item === key ? clean : item))
        );
        setSelectedProducts((prev) => {
          const next: Record<string, SelectedProduct> = {};
          Object.entries(prev).forEach(([id, product]) => {
            next[id] =
              product.section === key
                ? { ...product, section: clean }
                : product;
          });
          return next;
        });
        setInventory((prev) => {
          if (!(key in prev)) return prev;
          const next = { ...prev };
          next[clean] = next[key];
          delete next[key];
          return next;
        });
        setCategoryLabels((prev) => {
          if (!(key in prev)) return prev;
          const next = { ...prev };
          next[clean] = next[key];
          delete next[key];
          return next;
        });
      }
    } else {
      // Categoría del sistema: solo cambia la etiqueta visible del evento.
      // Aplicamos el cambio a todas las claves que comparten la misma
      // etiqueta base (ej. BEBIDA y ESTACION_BEBIDAS).
      const systemCategory = SYSTEM_CATEGORIES.find(
        (item) => item.id === key
      );
      const siblingKeys = SYSTEM_CATEGORIES.filter(
        (item) => item.label === systemCategory?.label
      ).map((item) => item.id);

      setCategoryLabels((prev) => {
        const next = { ...prev };
        siblingKeys.forEach((siblingKey) => {
          if (clean === systemCategory?.label) {
            delete next[siblingKey];
          } else {
            next[siblingKey] = clean;
          }
        });
        return next;
      });
    }

    setEditingCategory(null);
    toast.success("Categoría actualizada.", {
      description: "Guarda el evento para verla en la página pública.",
    });
  };

  async function uploadFile(file: File): Promise<string> {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.url) {
      throw new Error(data?.error || "No se pudo subir la imagen.");
    }
    return data.url as string;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!bannerUrl && !bannerFile) {
      setError("El Banner Horizontal es obligatorio.");
      return;
    }

    if (isRecurring && (!startDate || !endDate)) {
      setError("Indica el rango de fechas del evento recurrente.");
      return;
    }

    const customPercent = parseInt(minCustomPaymentPercent, 10);
    if (
      !allowFullPayment &&
      !allowCustomPayment &&
      !allowSplitPayment &&
      !allowPayAtEvent
    ) {
      setError("Habilita al menos una forma de pago para el evento.");
      return;
    }

    if (
      allowCustomPayment &&
      (!Number.isInteger(customPercent) || customPercent < 1 || customPercent > 100)
    ) {
      setError(
        "El porcentaje mínimo del pago personalizado debe estar entre 1 y 100."
      );
      return;
    }

    const formData = new FormData(e.currentTarget);
    const collaboratorCodeValue = String(
      formData.get("collaboratorCode") ?? ""
    ).trim();
    const discountCodeValue = String(
      formData.get("discountCode") ?? ""
    ).trim();

    if (hasCollaboratorCode && !collaboratorCodeValue) {
      setError(
        "Ingresa el código de colaborador o desactiva la opción para guardar el evento."
      );
      return;
    }

    if (hasPublicDiscountCode && !discountCodeValue) {
      setError(
        "Ingresa el código de descuento o desactiva la opción para guardar el evento."
      );
      return;
    }

    setLoading(true);
    setError(null);

    let nextBannerUrl = bannerUrl;
    let nextPosterUrl = posterUrl;
    let nextMapUrl = mapUrl;

    try {
      if (bannerFile) nextBannerUrl = await uploadFile(bannerFile);
      if (posterFile) nextPosterUrl = await uploadFile(posterFile);
      if (mapFile) nextMapUrl = await uploadFile(mapFile);
    } catch (err: any) {
      setError(err?.message || "Error subiendo imágenes");
      setLoading(false);
      return;
    }

    let resolvedStartsAt = startsAt;
    let resolvedEndsAt = endsAt;
    if (isRecurring) {
      resolvedStartsAt = `${startDate}T${startTime || "00:00"}`;
      resolvedEndsAt = `${endDate}T${endTime || "23:59"}`;
    }

    const formattedZones = zonas.map((z) => {
      const pricesObj: Record<string, number> = {};
      (z.prices ?? []).forEach((p) => {
        if (p.label && p.price) pricesObj[p.label.toLowerCase()] = parseFloat(p.price);
      });

      const cleanIncludedItems = (z.includedItems ?? []).filter(
        (item) => item.name.trim() !== ""
      );

      return {
        id: z.id,
        name: z.name,
        description: z.description || null,
        price: parseFloat(String(z.price)) || 0,
        capacity: parseInt(String(z.capacity)) || 0,
        type: z.type,
        prices: Object.keys(pricesObj).length > 0 ? pricesObj : null,
        presalePrice: z.presalePrice ? parseFloat(String(z.presalePrice)) : null,
        presaleEndsAt: z.presaleEndsAt || null,
        isCollaboratorOnly: z.isCollaboratorOnly === true,
        collaboratorPrice:
          z.collaboratorPrice !== null &&
          z.collaboratorPrice !== undefined &&
          String(z.collaboratorPrice).trim() !== ""
            ? parseFloat(String(z.collaboratorPrice))
            : null,
        includedItems: cleanIncludedItems.length > 0 ? cleanIncludedItems : null,
      };
    });

    const formattedProducts = Object.keys(selectedProducts).map((id) => {
      const product = selectedProducts[id];
      return {
        catalogItemId: id,
        customPrice: parseFloat(product.price) || 0,
        collaboratorPrice:
          product.collaboratorPrice.trim() === ""
            ? null
            : Math.max(parseFloat(product.collaboratorPrice) || 0, 0),
        stock:
          product.stock.trim() === ""
            ? null
            : Math.max(parseInt(product.stock, 10) || 0, 0),
        section: product.section || null,
        customName: product.name.trim() || null,
        customDescription: product.description.trim() || null,
      };
    });

    const formattedInventory = Object.entries(inventory)
      .filter(
        ([category, stock]) =>
          stock.trim() !== "" && inventoryCategories.includes(category)
      )
      .map(([category, stock]) => ({
        category,
        stock: Math.max(parseInt(stock, 10) || 0, 0),
      }));

    const payload = {
      eventId: initialData?.id,
      title: formData.get("title"),
      slug: formData.get("slug"),
      description: formData.get("description"),
      prefix: formData.get("prefix"),
      hasCollaboratorCode,
      collaboratorCode: hasCollaboratorCode
        ? formData.get("collaboratorCode")
        : null,
      hasPublicDiscountCode,
      discountCode: hasPublicDiscountCode
        ? formData.get("discountCode")
        : null,
      discountType: hasPublicDiscountCode
        ? formData.get("discountType")
        : null,
      discountValue: hasPublicDiscountCode
        ? formData.get("discountValue")
        : null,
      discountAppliesTo: hasPublicDiscountCode
        ? formData.get("discountAppliesTo")
        : null,
      type: formData.get("type"),
      accessModel: formData.get("accessModel"),
      status: formData.get("status"),
      startsAt: resolvedStartsAt,
      endsAt: resolvedEndsAt,
      isRecurring,
      recurringDays: formData.get("recurringDays"),
      startTime: isRecurring ? startTime : null,
      endTime: isRecurring ? endTime : null,
      maxCapacity: isSoldOut
        ? initialMaxCapacity
        : formData.get("maxCapacity"),
      venueId: formData.get("venueId"),
      bannerImage: nextBannerUrl,
      posterImage: nextPosterUrl,
      seatingMapImage: nextMapUrl,
      zones: formattedZones,
      products: formattedProducts,
      inventory: formattedInventory,
      customCategories: productCategories.filter(
        (category) => !SYSTEM_CATEGORY_IDS.has(category)
      ),
      categoryLabels,
      artists: formData.get("artists"),
      showTime: formData.get("showTime"),
      doorsOpen: formData.get("doorsOpen"),
      locationDetails: formData.get("locationDetails"),
      rulesText: formData.get("rulesText"),
      paymentInfo: formData.get("paymentInfo"),
      termsText: formData.get("termsText"),
      termsAndConditions: formData.get("termsAndConditions"),
      earlyPassInfo: formData.get("earlyPassInfo"),
      earlyPassPrice: formData.get("earlyPassPrice"),
      organizerInfo: formData.get("organizerInfo"),
      badge: formData.get("badge"),
      allowFullPayment,
      allowCustomPayment,
      minCustomPaymentPercent: Number.isInteger(customPercent) ? customPercent : 20,
      allowSplitPayment,
      allowPayAtEvent,
      requireSecurityScan,
      requireAccountingValidation,
    };

    try {
      const res = await fetch("/api/admin/events", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error || "Error al guardar el evento");
        setLoading(false);
        return;
      }

      if (data?.reactivated) {
        toast.success("Aforo ampliado. El evento vuelve a estar a la venta.", {
          description: "Estado actualizado a Publicado (PUBLISHED).",
        });
      } else {
        toast.success(isEdit ? "Evento actualizado" : "Evento Guardado", {
          description: "Redirigiendo a la lista de eventos...",
        });
      }
      router.push("/admin/eventos");
      router.refresh();
    } catch {
      setError("Error de conexión con el servidor");
      setLoading(false);
    }
  }

  async function handleEnableMoreSeats() {
    if (!isEdit || !initialData?.id || enablingSeats) return;

    const requested = Number(addedCapacity);
    if (!Number.isInteger(requested) || requested <= 0) {
      toast.error("Ingresa una cantidad válida de entradas.");
      return;
    }

    setEnablingSeats(true);
    try {
      const res = await fetch("/api/admin/events/capacity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: initialData.id,
          addedCapacity: requested,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || data?.success === false) {
        toast.error(data?.error || "No se pudieron habilitar más entradas.");
        return;
      }

      toast.success("Aforo ampliado. Evento a la venta de nuevo", {
        description:
          typeof data?.maxCapacity === "number"
            ? `Se habilitaron ${requested} entradas. Nuevo aforo máximo: ${data.maxCapacity}.`
            : `Se habilitaron ${requested} entradas.`,
      });

      setCapacityModalOpen(false);
      // Recarga completa para que el aforo y el estado se reflejen
      // con los datos frescos del servidor.
      window.setTimeout(() => window.location.reload(), 800);
    } catch {
      toast.error("Error de conexión con el servidor.");
    } finally {
      setEnablingSeats(false);
    }
  }

  async function handleAddMoreStock() {
    if (!stockModal || !isEdit || !initialData?.id || addingStock) return;

    const requested = Number(addedStock);
    if (!Number.isInteger(requested) || requested <= 0) {
      toast.error("Ingresa una cantidad válida de stock.");
      return;
    }

    setAddingStock(true);
    try {
      const res = await fetch("/api/admin/events/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: initialData.id,
          targetType: stockModal.targetType,
          category: stockModal.category,
          productId: stockModal.productId,
          catalogItemId: stockModal.catalogItemId,
          addedStock: requested,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || data?.success === false) {
        toast.error(data?.error || "No se pudo añadir más stock.");
        return;
      }

      const newStock = Number(data?.newStock ?? requested);

      if (stockModal.targetType === "CATEGORY" && stockModal.category) {
        const category = stockModal.category;
        setInventory((prev) => ({ ...prev, [category]: String(newStock) }));
      } else if (stockModal.catalogItemId) {
        const catalogItemId = stockModal.catalogItemId;
        setSelectedProducts((prev) => ({
          ...prev,
          [catalogItemId]: {
            ...prev[catalogItemId],
            price: prev[catalogItemId]?.price ?? "",
            stock: String(newStock),
            section: prev[catalogItemId]?.section ?? "",
          },
        }));
      }

      toast.success("Stock ampliado", {
        description: `Se añadieron ${requested} unidades a ${stockModal.label}. Nuevo stock: ${newStock}.${
          data?.createdAtLima ? ` Registrado: ${data.createdAtLima} (Lima).` : ""
        }`,
      });

      if (data?.reactivated) {
        toast.success("Evento reactivado", {
          description: "El evento vuelve a estar publicado (PUBLISHED).",
        });
      }

      setStockModal(null);
      router.refresh();
    } catch {
      toast.error("Error de conexión con el servidor.");
    } finally {
      setAddingStock(false);
    }
  }

  const summaryRows = useMemo(() => {
    if (!reservationSummary) return [];
    return Object.entries(reservationSummary.byStatus).map(([status, count]) => ({
      status,
      label: STATUS_LABELS[status] ?? status,
      count,
    }));
  }, [reservationSummary]);

  return (
    <div className="min-h-screen bg-[#F4F6FA] p-6 md:p-10 font-sans text-[#0B1938]">
      <div className="max-w-5xl mx-auto">
        <div className="mb-10">
          <Link
            href="/admin/eventos"
            className="text-sm font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-2 mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Volver a Eventos
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-display font-black text-[#0B1938] uppercase tracking-tight">
                {isEdit ? `Editar: ${initialData?.title}` : "Crear Nuevo Evento"}
              </h1>
              <p className="text-slate-500 mt-1 font-medium">
                {isEdit
                  ? "Edita toda la información del evento: fechas, zonas, precios, imágenes y productos."
                  : "Configura la información completa del evento, zonas, menús y productos."}
              </p>
            </div>

            {isEdit && reservationSummary && (
              <button
                type="button"
                onClick={() => setSummaryOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 transition-colors hover:border-[#1D5BFF]/40 hover:text-[#1D5BFF]"
              >
                <BarChart3 className="w-4 h-4" /> Resumen de Reservas
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 p-4 mb-6 text-sm font-bold rounded-xl">
            {error}
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit} className="space-y-8">
          {/* SECCIÓN 1: INFORMACIÓN BÁSICA */}
          <div className="bg-white text-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-xl font-display font-black uppercase text-[#0F4C81] mb-6 flex items-center gap-3 border-b-2 border-[#C5A059] pb-3">
              <Calendar className="w-6 h-6" /> 1. Información Básica
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Título del Evento
                </label>
                <input
                  name="title"
                  required
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Slug (URL)
                </label>
                <input
                  name="slug"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-mono text-sm rounded-lg"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Se genera automáticamente desde el título. Puedes ajustarlo.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Prefijo de Códigos
                </label>
                <input
                  name="prefix"
                  maxLength={12}
                  defaultValue={initialData?.prefix ?? ""}
                  placeholder="Ej: GALA"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-mono text-sm uppercase rounded-lg"
                />
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <label
                  htmlFor="has-collaborator-code"
                  className="flex cursor-pointer items-start justify-between gap-3"
                >
                  <span className="block">
                    <span className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
                      Código de Colaborador
                    </span>
                    <span className="mt-1 block text-[11px] text-slate-500">
                      Llave que desbloquea zonas e ítems exclusivos.
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <input
                      id="has-collaborator-code"
                      type="checkbox"
                      checked={hasCollaboratorCode}
                      onChange={(e) =>
                        setHasCollaboratorCode(e.target.checked)
                      }
                      className="h-5 w-5 cursor-pointer accent-[#C5A059]"
                    />
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#A9822F]">
                      Activar
                    </span>
                  </span>
                </label>

                {hasCollaboratorCode && (
                  <div className="mt-3">
                    <input
                      name="collaboratorCode"
                      maxLength={40}
                      defaultValue={initialData?.collaboratorCode ?? ""}
                      placeholder="Ej: COLABORADOR"
                      className="w-full bg-white border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-mono text-sm uppercase rounded-lg"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      El cliente lo ingresa en el checkout para acceder a los
                      precios de colaborador.
                    </p>
                  </div>
                )}

                {!hasCollaboratorCode && (
                  <p className="mt-3 rounded-lg bg-white/80 px-3 py-2 text-[11px] font-medium text-slate-500">
                    Desactivado. El checkout no mostrará esta opción.
                  </p>
                )}
              </div>

              {/* CÓDIGO DE DESCUENTO PÚBLICO */}
              <div className="md:col-span-2 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                <label
                  htmlFor="has-public-discount-code"
                  className="flex cursor-pointer items-start justify-between gap-3"
                >
                  <span className="flex items-start gap-2">
                    <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C81]" />
                    <span className="block">
                      <span className="block text-xs font-black uppercase tracking-wider text-[#0F4C81]">
                        Código de Descuento (público)
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        Descuento que el cliente puede aplicar en el checkout.
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <input
                      id="has-public-discount-code"
                      type="checkbox"
                      checked={hasPublicDiscountCode}
                      onChange={(e) =>
                        setHasPublicDiscountCode(e.target.checked)
                      }
                      className="h-5 w-5 cursor-pointer accent-[#1D5BFF]"
                    />
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#0F4C81]">
                      Activar
                    </span>
                  </span>
                </label>

                {hasPublicDiscountCode && (
                  <>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                          Código
                        </label>
                        <input
                          name="discountCode"
                          maxLength={40}
                          defaultValue={initialData?.discountCode ?? ""}
                          placeholder="Ej: PROMO10"
                          className="w-full bg-white border border-gray-200 p-2.5 text-gray-900 focus:border-[#0F4C81] outline-none font-mono text-sm uppercase rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                          Tipo
                        </label>
                        <select
                          name="discountType"
                          defaultValue={initialData?.discountType ?? "PERCENTAGE"}
                          className="w-full bg-white border border-gray-200 p-2.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium text-sm rounded-lg"
                        >
                          <option value="PERCENTAGE">Porcentaje (%)</option>
                          <option value="FIXED">Monto fijo (S/)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                          Valor
                        </label>
                        <input
                          name="discountValue"
                          type="number"
                          min="0.01"
                          step="0.01"
                          defaultValue={
                            initialData?.discountValue === null ||
                            initialData?.discountValue === undefined
                              ? ""
                              : String(initialData.discountValue)
                          }
                          placeholder="Ej: 10"
                          className="w-full bg-white border border-gray-200 p-2.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium text-sm rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                          Aplica a
                        </label>
                        <select
                          name="discountAppliesTo"
                          defaultValue={initialData?.discountAppliesTo ?? "BOTH"}
                          className="w-full bg-white border border-gray-200 p-2.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium text-sm rounded-lg"
                        >
                          <option value="BOTH">Entradas e ítems</option>
                          <option value="TICKETS">Solo entradas</option>
                          <option value="ITEMS">Solo ítems / consumos</option>
                        </select>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      El cliente ingresa este código en el checkout y el
                      descuento se aplica al total.
                    </p>
                  </>
                )}

                {!hasPublicDiscountCode && (
                  <p className="mt-3 rounded-lg bg-white/80 px-3 py-2 text-[11px] font-medium text-slate-500">
                    Desactivado. El checkout no mostrará esta opción.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Modelo de Acceso
                </label>
                <select
                  name="accessModel"
                  defaultValue={initialData?.accessModel ?? "TICKETED"}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                >
                  <option value="TICKETED">Ticketed (Con Entrada / Zonas)</option>
                  <option value="FREE_ENTRY">Free Entry (Entrada Libre / Kermés)</option>
                  <option value="RESERVATION">Reservation (Solo Reserva / Pago en Local)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Tipo de Evento
                </label>
                <select
                  name="type"
                  defaultValue={initialData?.type ?? "CONCIERTO"}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                >
                  <option value="CONCIERTO">Concierto</option>
                  <option value="BUFFET">Buffet</option>
                  <option value="KERMES">Kermés</option>
                  <option value="CORPORATIVO">Corporativo</option>
                  <option value="FIESTA">Fiesta</option>
                  <option value="TEATRO">Teatro</option>
                  <option value="EXPERIENCIA">Experiencia</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Estado del Evento
                </label>
                <select
                  name="status"
                  defaultValue={initialData?.status ?? "DRAFT"}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                >
                  <option value="DRAFT">Borrador (No visible en Home)</option>
                  <option value="PUBLISHED">Publicado (Visible en Home)</option>
                  <option value="SOLD_OUT">Agotado</option>
                  <option value="FINISHED">Finalizado</option>
                  <option value="CANCELLED">Cancelado</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Descripción
                </label>
                <textarea
                  name="description"
                  required
                  defaultValue={initialData?.description ?? ""}
                  rows={3}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Etiqueta (Badge)
                </label>
                <input
                  name="badge"
                  defaultValue={initialData?.badge ?? ""}
                  placeholder="Ej: Últimas entradas"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* SECCIÓN 2: FECHAS Y ESPACIO */}
          <div className="bg-white text-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-xl font-display font-black uppercase text-[#0F4C81] mb-6 flex items-center gap-3 border-b-2 border-[#C5A059] pb-3">
              <MapPin className="w-6 h-6" /> 2. Fechas y Espacio
            </h2>

            <label className="flex items-center gap-3 rounded-xl border border-[#0F4C81]/20 bg-[#0F4C81]/5 p-4 mb-6 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="w-5 h-5 accent-[#0F4C81]"
              />
              <span>
                <span className="block text-sm font-bold text-[#0F4C81]">
                  Evento de múltiples días / recurrente
                </span>
                <span className="block text-xs text-slate-500">
                  Ej. Kermés de lunes a viernes. Se muestra un rango de fechas en lugar de un único día.
                </span>
              </span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {isRecurring ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Fecha de Inicio del Rango
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Fecha de Fin del Rango
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Hora de Inicio
                    </label>
                    <input
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Hora de Fin
                    </label>
                    <input
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Días Recurrentes
                    </label>
                    <input
                      name="recurringDays"
                      defaultValue={initialData?.recurringDays ?? ""}
                      placeholder="Ej: Lunes a Viernes"
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Fecha/Hora Inicio
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      Fecha/Hora Fin
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                    />
                  </div>
                </>
              )}

              {!isSoldOut && (
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                    Aforo Máximo
                  </label>
                  <input
                    name="maxCapacity"
                    type="number"
                    required
                    defaultValue={initialData?.maxCapacity ?? ""}
                    className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                  />
                </div>
              )}

              {isSoldOut && (
                <div className="md:col-span-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <p className="text-sm font-black uppercase tracking-wider text-amber-800">
                        Evento agotado
                      </p>
                      <p className="mt-1 text-xs font-medium leading-relaxed text-amber-700">
                        Aforo actual: {initialMaxCapacity} · Tickets vendidos:{" "}
                        {soldTickets}. Habilita más entradas para reactivar la
                        venta al instante.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAddedCapacity("50");
                        setCapacityModalOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-emerald-700 min-h-[44px] shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      Habilitar más entradas
                    </button>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Espacio (Venue)
                </label>
                <select
                  name="venueId"
                  value={venueId}
                  onChange={(event) => setVenueId(event.target.value)}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                >
                  <option value="">Sin asignar</option>
                  {venueId && !venues.some((v) => v.id === venueId) && (
                    <option value={venueId}>
                      {initialData?.venueName || "Lugar asignado"}
                    </option>
                  )}
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (Cap: {v.capacity})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Apertura de Puertas
                </label>
                <input
                  name="doorsOpen"
                  defaultValue={initialData?.doorsOpen ?? ""}
                  placeholder="Ej: 7:00 PM"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Hora del Show
                </label>
                <input
                  name="showTime"
                  defaultValue={initialData?.showTime ?? ""}
                  placeholder="Ej: 8:00 PM"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Ubicación / Indicaciones
                </label>
                <input
                  name="locationDetails"
                  defaultValue={initialData?.locationDetails ?? ""}
                  placeholder="Ej: Av. Sesquicentenario #610"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* SECCIÓN 3: ZONAS Y PRECIOS */}
          <div className="bg-white text-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center mb-6 border-b-2 border-[#C5A059] pb-3">
              <h2 className="text-xl font-display font-black uppercase text-[#0F4C81] flex items-center gap-3">
                <Ticket className="w-6 h-6" /> 3. Zonas, Precios y Menús
              </h2>
              <button
                type="button"
                onClick={handleAddZona}
                className="bg-[#0F4C81] hover:bg-[#C5A059] text-white px-4 py-2 text-xs font-bold uppercase transition-colors flex items-center gap-2 rounded-lg"
              >
                <Plus className="w-4 h-4" /> Agregar Zona
              </button>
            </div>

            <div className="space-y-6">
              {zonas.map((zona, index) => (
                <div
                  key={zona.id ?? `new-${index}`}
                  className="bg-[#F4F6FA] p-4 border border-gray-200 rounded-xl"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end mb-3">
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Nombre Zona
                      </label>
                      <input
                        value={zona.name}
                        onChange={(e) =>
                          handleZonaChange(index, "name", e.target.value)
                        }
                        placeholder="Ej: Menú Adulto (03 tiempos)"
                        required
                        className="w-full bg-white border border-gray-200 p-2 text-gray-900 outline-none focus:border-[#0F4C81] rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Tipo
                      </label>
                      <select
                        value={zona.type}
                        onChange={(e) =>
                          handleZonaChange(index, "type", e.target.value)
                        }
                        className="w-full bg-white border border-gray-200 p-2 text-gray-900 outline-none focus:border-[#0F4C81] rounded-lg"
                      >
                        <option value="ZONA">Zona</option>
                        <option value="MESA">Mesa</option>
                        <option value="ESTACION">Estación</option>
                        <option value="PAQUETE">Paquete</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Precio Regular
                      </label>
                      <input
                        type="number"
                        value={zona.price}
                        onChange={(e) =>
                          handleZonaChange(index, "price", e.target.value)
                        }
                        placeholder="0.00"
                        className="w-full bg-white border border-gray-200 p-2 text-gray-900 outline-none focus:border-[#0F4C81] rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                        Aforo
                      </label>
                      <input
                        type="number"
                        value={zona.capacity}
                        onChange={(e) =>
                          handleZonaChange(index, "capacity", e.target.value)
                        }
                        placeholder="50"
                        required
                        className="w-full bg-white border border-gray-200 p-2 text-gray-900 outline-none focus:border-[#0F4C81] rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2 flex justify-end">
                      {zonas.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveZona(index)}
                          className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors rounded-lg"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* PRECIO DE COLABORADOR */}
                  <div className="bg-amber-50/60 p-3 rounded-lg mb-3 border border-amber-200 flex items-center gap-4 flex-wrap">
                    <label className="flex items-center gap-2 shrink-0 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={zona.isCollaboratorOnly === true}
                        onChange={(e) =>
                          handleZonaChange(
                            index,
                            "isCollaboratorOnly",
                            e.target.checked
                          )
                        }
                        className="h-4 w-4 accent-[#0F4C81]"
                      />
                      <span className="text-[10px] font-black text-[#0F4C81] uppercase">
                        Exclusivo para Colaboradores
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">
                        Precio Colaborador S/
                      </label>
                      <input
                        type="number"
                        value={zona.collaboratorPrice ?? ""}
                        onChange={(e) =>
                          handleZonaChange(
                            index,
                            "collaboratorPrice",
                            e.target.value
                          )
                        }
                        placeholder="0.00"
                        className="w-24 bg-white border border-gray-200 p-1.5 text-sm outline-none focus:border-[#0F4C81] rounded"
                      />
                    </div>
                    <p className="w-full text-[10px] text-amber-700/80">
                      La zona solo se muestra al aplicar el código de
                      colaborador. Si no defines un precio especial, se usa el
                      precio regular.
                    </p>
                  </div>

                  {/* PREVENTA */}
                  <div className="bg-white p-3 rounded-lg mb-3 border border-blue-100 flex items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-2 shrink-0">
                      <Info className="w-4 h-4 text-[#0F4C81]" />
                      <span className="text-[10px] font-bold text-[#0F4C81] uppercase">
                        Preventa (Opcional)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">
                        Precio S/
                      </label>
                      <input
                        type="number"
                        value={zona.presalePrice ?? ""}
                        onChange={(e) =>
                          handleZonaChange(index, "presalePrice", e.target.value)
                        }
                        placeholder="0.00"
                        className="w-24 bg-white border border-gray-200 p-1.5 text-sm outline-none focus:border-[#0F4C81] rounded"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] font-bold text-gray-500 uppercase">
                        Válido hasta
                      </label>
                      <input
                        type="datetime-local"
                        value={zona.presaleEndsAt ?? ""}
                        onChange={(e) =>
                          handleZonaChange(index, "presaleEndsAt", e.target.value)
                        }
                        className="bg-white border border-gray-200 p-1.5 text-sm outline-none focus:border-[#0F4C81] rounded"
                      />
                    </div>
                  </div>

                  {/* ¿QUÉ INCLUYE? — textarea grande */}
                  <div className="mb-3">
                    <label className="block text-[10px] font-bold text-[#0F4C81] uppercase mb-1">
                      ¿Qué incluye esta entrada?
                    </label>
                    <textarea
                      rows={4}
                      value={zona.description ?? ""}
                      onChange={(e) =>
                        handleZonaChange(index, "description", e.target.value)
                      }
                      placeholder="Describe el menú, beneficios y todo lo que incluye esta entrada (texto largo permitido)..."
                      className="w-full bg-white border border-gray-200 p-3 text-sm text-gray-900 outline-none focus:border-[#0F4C81] rounded-lg min-h-[110px]"
                    />
                    <p className="mt-1 text-[10px] text-slate-400">
                      Mínimo 4 líneas de texto. Se muestra en la página pública del evento.
                    </p>
                  </div>

                  {/* TARIFAS ADICIONALES */}
                  <div className="pl-4 border-l-2 border-[#C5A059] mb-3">
                    <p className="text-[10px] font-bold text-gray-600 uppercase mb-2">
                      Tarifas Adicionales (Adulto/Niño)
                    </p>
                    {(zona.prices ?? []).map((price, pIndex) => (
                      <div key={pIndex} className="flex gap-2 mb-2 items-center">
                        <input
                          placeholder="Ej: Adulto"
                          value={price.label}
                          onChange={(e) =>
                            handlePriceTierChange(index, pIndex, "label", e.target.value)
                          }
                          className="w-1/3 bg-white border border-gray-200 p-2 text-sm rounded"
                        />
                        <input
                          type="number"
                          placeholder="S/ 0.00"
                          value={price.price}
                          onChange={(e) =>
                            handlePriceTierChange(index, pIndex, "price", e.target.value)
                          }
                          className="w-1/3 bg-white border border-gray-200 p-2 text-sm rounded"
                        />
                        <button
                          type="button"
                          onClick={() => removePriceTier(index, pIndex)}
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addPriceTier(index)}
                      className="text-xs font-bold text-[#0F4C81] hover:text-[#C5A059] flex items-center gap-1 mt-1"
                    >
                      <Plus className="w-3 h-3" /> Añadir Tarifa
                    </button>
                  </div>

                  {/* ÍTEMS INCLUIDOS ESTRUCTURADOS */}
                  <div className="pl-4 border-l-2 border-[#0F4C81] mt-3">
                    <p className="text-[10px] font-bold text-[#0F4C81] uppercase mb-2">
                      Detalle del menú incluido (opcional)
                    </p>
                    {(zona.includedItems ?? []).map((item, iIndex) => (
                      <div key={iIndex} className="flex gap-2 mb-2 items-start">
                        <div className="w-1/3">
                          <input
                            placeholder="Ej: Aperitivo"
                            value={item.name}
                            onChange={(e) =>
                              handleIncludedItemChange(index, iIndex, "name", e.target.value)
                            }
                            className="w-full bg-white border border-gray-200 p-2 text-sm font-bold rounded"
                          />
                        </div>
                        <div className="w-2/3 flex gap-2">
                          <input
                            placeholder="Ej: Cóctel de frutos rojos"
                            value={item.description}
                            onChange={(e) =>
                              handleIncludedItemChange(
                                index,
                                iIndex,
                                "description",
                                e.target.value
                              )
                            }
                            className="w-full bg-white border border-gray-200 p-2 text-sm rounded"
                          />
                          <button
                            type="button"
                            onClick={() => removeIncludedItem(index, iIndex)}
                            className="text-red-500 hover:text-red-700 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addIncludedItem(index)}
                      className="text-xs font-bold text-[#0F4C81] hover:text-[#C5A059] flex items-center gap-1 mt-1"
                    >
                      <Plus className="w-3 h-3" /> Añadir Ítem al Menú
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SECCIÓN 4: CATEGORÍAS DE PRODUCTOS Y CONSUMO */}
          <div className="bg-white text-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-xl font-display font-black uppercase text-[#0F4C81] mb-3 flex items-center gap-3 border-b-2 border-[#C5A059] pb-3">
              <Layers className="w-6 h-6" /> 4. Categorías de Productos y Consumo
            </h2>
            <p className="text-xs text-gray-500 mb-6 font-medium">
              Crea estaciones o categorías propias del evento (ej. “Estaciones de Kermés”) y asocia cada producto a una de ellas.
            </p>

            <div className="bg-[#F4F6FA] border border-gray-200 rounded-xl p-4 mb-8">
              <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                <div className="flex-1">
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                    Nueva Categoría de Producto
                  </label>
                  <input
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="Ej: Estación de Kermés, Parrilla, Barra de Autor..."
                    className="w-full bg-white border border-gray-200 p-2.5 text-sm rounded-lg outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="inline-flex items-center justify-center gap-2 bg-[#0F4C81] hover:bg-[#C5A059] text-white px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  <Plus className="w-4 h-4" /> Añadir Categoría
                </button>
              </div>

              {productCategories.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  {productCategories.map((category) => {
                    const isEditingThis =
                      editingCategory?.key === category &&
                      editingCategory.kind === "custom";

                    return (
                      <span
                        key={category}
                        className="inline-flex items-center gap-2 rounded-full border border-[#0F4C81]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#0F4C81]"
                      >
                        {isEditingThis ? (
                          <>
                            <input
                              autoFocus
                              value={editingCategory.value}
                              onChange={(e) =>
                                setEditingCategory({
                                  ...editingCategory,
                                  value: e.target.value,
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitEditCategory();
                                if (e.key === "Escape") cancelEditCategory();
                              }}
                              className="w-40 rounded border border-[#0F4C81]/30 px-2 py-1 text-xs outline-none focus:border-[#0F4C81]"
                            />
                            <button
                              type="button"
                              onClick={commitEditCategory}
                              className="text-emerald-600 hover:text-emerald-700"
                              aria-label={`Guardar ${category}`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditCategory}
                              className="text-slate-400 hover:text-red-500"
                              aria-label="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            {category}
                            <button
                              type="button"
                              onClick={() =>
                                startEditCategory(category, category, "custom")
                              }
                              className="text-slate-400 hover:text-[#0F4C81]"
                              aria-label={`Editar ${category}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteCategory(category)}
                              className="text-slate-400 hover:text-red-500"
                              aria-label={`Eliminar ${category}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* INVENTARIO POR CATEGORÍA / ESTACIÓN */}
            <div className="mb-8 rounded-xl border border-[#0F4C81]/15 bg-white p-4">
              <div className="mb-1 flex items-center gap-2">
                <Package className="h-5 w-5 text-[#0F4C81]" />
                <h3 className="text-sm font-display font-black uppercase tracking-wide text-[#0F4C81]">
                  Inventario por categoría
                </h3>
              </div>
              <p className="mb-4 text-xs font-medium text-slate-500">
                Define el stock inicial por estación o categoría (ej. Fondos: 50).
                Si se deja vacío, el stock es ilimitado. Cada compra o reserva
                descuenta automáticamente las unidades disponibles.
              </p>

              {inventoryCategories.length === 0 ? (
                <p className="text-xs italic text-slate-400">
                  Agrega una categoría o selecciona productos para configurar su
                  stock.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {inventoryCategories.map((category) => {
                    const categoryLabel = resolveCategoryLabel(
                      category,
                      categoryLabels
                    );
                    return (
                      <div
                        key={category}
                        className="rounded-lg border border-gray-200 bg-[#F8F9FA] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wider text-[#0F4C81]">
                            {categoryLabel}
                          </span>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={inventory[category] ?? ""}
                            onChange={(e) =>
                              setInventory((prev) => ({
                                ...prev,
                                [category]: e.target.value,
                              }))
                            }
                            placeholder="∞"
                            className="w-20 rounded-md border border-gray-300 bg-white p-1.5 text-center text-sm font-bold text-[#0F4C81] outline-none focus:border-[#C5A059]"
                          />
                        </div>
                        {isEdit && isZeroStock(inventory[category]) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddedStock("20");
                              setStockModal({
                                targetType: "CATEGORY",
                                category,
                                label: categoryLabel,
                              });
                            }}
                            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-emerald-700"
                          >
                            <Plus className="w-3.5 h-3.5" /> Añadir más stock
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <h3 className="text-sm font-display font-black uppercase text-[#0F4C81] mb-4 flex items-center gap-2">
              <Package className="w-5 h-5" /> Menús, Bebidas y Estaciones
            </h3>

            {SYSTEM_CATEGORIES.map((categoryObj) => {
              const category = categoryObj.id;
              const items = groupedCatalogItems[category] || [];

              return (
                <div
                  key={category}
                  className="mb-8 last:mb-0 bg-[#F8F9FA] p-5 rounded-xl border border-gray-200"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-4 pb-3 border-b border-gray-300">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-[#0F4C81]/10 p-2 rounded-full">
                        {getCategoryIcon(category)}
                      </div>
                      {editingCategory?.key === category &&
                      editingCategory.kind === "system" ? (
                        <div className="flex min-w-0 items-center gap-1.5">
                          <input
                            autoFocus
                            value={editingCategory.value}
                            onChange={(e) =>
                              setEditingCategory({
                                ...editingCategory,
                                value: e.target.value,
                              })
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitEditCategory();
                              if (e.key === "Escape") cancelEditCategory();
                            }}
                            className="w-full max-w-[280px] rounded border border-[#0F4C81]/30 px-2 py-1 text-sm font-bold text-[#0F4C81] outline-none focus:border-[#0F4C81]"
                          />
                          <button
                            type="button"
                            onClick={commitEditCategory}
                            className="text-emerald-600 hover:text-emerald-700"
                            aria-label="Guardar nombre de categoría"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditCategory}
                            className="text-slate-400 hover:text-red-500"
                            aria-label="Cancelar edición"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <h3 className="min-w-0 truncate font-display font-black text-lg text-[#0F4C81] uppercase tracking-wide">
                            {resolveCategoryLabel(category, categoryLabels)}
                          </h3>
                          <button
                            type="button"
                            onClick={() =>
                              startEditCategory(
                                category,
                                resolveCategoryLabel(category, categoryLabels),
                                "system"
                              )
                            }
                            className="shrink-0 text-slate-400 hover:text-[#0F4C81]"
                            aria-label={`Editar nombre de ${categoryObj.label}`}
                            title="Editar nombre de la categoría"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setNewProductForm({
                          isOpen: true,
                          category,
                          name: "",
                          price: "",
                          description: "",
                        })
                      }
                      className="bg-white hover:bg-[#0F4C81] hover:text-white text-[#0F4C81] border border-[#0F4C81]/30 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded transition-colors flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Añadir Nuevo
                    </button>
                  </div>

                  {newProductForm.isOpen && newProductForm.category === category && (
                    <div className="mb-4 bg-white p-4 rounded-lg border-2 border-[#C5A059] shadow-md flex flex-wrap items-end gap-3 animate-in fade-in slide-in-from-top-2">
                      <div className="flex-1 min-w-[150px]">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">
                          Nombre del Producto
                        </label>
                        <input
                          autoFocus
                          type="text"
                          value={newProductForm.name}
                          onChange={(e) =>
                            setNewProductForm({ ...newProductForm, name: e.target.value })
                          }
                          className="w-full p-2 border border-gray-300 rounded text-sm"
                          placeholder="Ej. Ceviche Mixto"
                        />
                      </div>
                      <div className="w-24">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">
                          Precio Base
                        </label>
                        <input
                          type="number"
                          value={newProductForm.price}
                          onChange={(e) =>
                            setNewProductForm({ ...newProductForm, price: e.target.value })
                          }
                          className="w-full p-2 border border-gray-300 rounded text-sm"
                          placeholder="0.00"
                        />
                      </div>
                      <div className="w-full">
                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1">
                          Descripción (visible en la carta del evento)
                        </label>
                        <textarea
                          rows={2}
                          value={newProductForm.description}
                          onChange={(e) =>
                            setNewProductForm({
                              ...newProductForm,
                              description: e.target.value,
                            })
                          }
                          maxLength={500}
                          className="w-full p-2 border border-gray-300 rounded text-sm resize-none"
                          placeholder="Ej. Ceviche fresco con leche de tigre y camote."
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleCreateNewProduct}
                        className="bg-[#C5A059] hover:bg-[#0F4C81] text-white px-4 py-2 rounded text-xs font-bold uppercase h-[38px]"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setNewProductForm({ ...newProductForm, isOpen: false })
                        }
                        className="text-gray-400 hover:text-red-500 h-[38px]"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {items.length === 0 && !newProductForm.isOpen && (
                      <p className="text-xs text-gray-400 italic">
                        No hay productos en esta categoría. Usa el botón de arriba para crear uno.
                      </p>
                    )}
                    {items.map((item: any) => {
                      const isSelected = selectedProducts[item.id] !== undefined;
                      const customName =
                        selectedProducts[item.id]?.name?.trim() ?? "";
                      return (
                        <div
                          key={item.id}
                          className={`rounded-lg border transition-colors ${
                            isSelected
                              ? "border-[#0F4C81]/30 bg-white shadow-sm"
                              : "border-gray-200 bg-gray-50"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 px-2.5 py-2 sm:gap-3 sm:px-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleProduct(item)}
                              aria-label={`Seleccionar ${item.name}`}
                              className="h-4 w-4 shrink-0 cursor-pointer accent-[#0F4C81]"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className="truncate text-sm font-bold text-gray-900"
                                title={item.name}
                              >
                                {item.name}
                              </p>
                              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                Base: S/ {item.basePrice}
                                {customName && customName !== item.name
                                  ? ` · Web: ${customName}`
                                  : ""}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <span className="text-[10px] font-bold uppercase text-gray-400">
                                S/
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                value={selectedProducts[item.id]?.price ?? ""}
                                onChange={(e) =>
                                  handleProductPriceChange(item.id, e.target.value)
                                }
                                disabled={!isSelected}
                                placeholder="0.00"
                                aria-label={`Precio de ${item.name}`}
                                className={`w-[76px] rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-bold text-[#0F4C81] outline-none focus:border-[#C5A059] ${
                                  !isSelected
                                    ? "cursor-not-allowed opacity-40"
                                    : ""
                                }`}
                              />
                              <span className="ml-1 text-[9px] font-bold uppercase text-amber-600">
                                Colab.
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                value={
                                  selectedProducts[item.id]?.collaboratorPrice ?? ""
                                }
                                onChange={(e) =>
                                  handleProductCollaboratorPriceChange(
                                    item.id,
                                    e.target.value
                                  )
                                }
                                disabled={!isSelected}
                                placeholder="0.00"
                                aria-label={`Precio colaborador de ${item.name}`}
                                title="Precio exclusivo para colaboradores (opcional)"
                                className={`w-[72px] rounded border border-amber-300 bg-amber-50/60 px-2 py-1.5 text-sm font-bold text-amber-700 outline-none focus:border-[#C5A059] ${
                                  !isSelected
                                    ? "cursor-not-allowed opacity-40"
                                    : ""
                                }`}
                              />
                              {isSelected && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingProduct({
                                        id: item.id,
                                        name: item.name,
                                        basePrice: item.basePrice,
                                      })
                                    }
                                    title="Editar detalles del producto"
                                    aria-label={`Editar ${item.name}`}
                                    className="rounded-md p-2 text-slate-400 transition-colors hover:bg-[#0F4C81]/10 hover:text-[#0F4C81]"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteProduct(item.id)}
                                    title="Quitar producto del evento"
                                    aria-label={`Quitar ${item.name} del evento`}
                                    className="rounded-md p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {pendingDeleteProduct === item.id && (
                            <div className="border-t border-red-200 bg-red-50 p-2.5">
                              <p className="text-[11px] font-bold text-red-700">
                                ¿Quitar “{item.name}” de este evento?
                              </p>
                              <p className="mt-0.5 text-[10px] leading-relaxed text-red-600">
                                No se elimina del catálogo global: solo se quita
                                de este evento.
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void removeProductFromEvent(item.id)
                                  }
                                  disabled={deletingProductId === item.id}
                                  className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                                >
                                  {deletingProductId === item.id && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  {deletingProductId === item.id
                                    ? "Quitando..."
                                    : "Sí, quitar"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteProduct(null)}
                                  disabled={deletingProductId === item.id}
                                  className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* SECCIÓN 5: IMÁGENES */}
          <div className="bg-white text-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-xl font-display font-black uppercase text-[#0F4C81] mb-6 flex items-center gap-3 border-b-2 border-[#C5A059] pb-3">
              <ImageIcon className="w-6 h-6" /> 5. Imágenes y Referencias
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Banner Horizontal {isEdit ? "" : "(Obligatorio)"}
                </label>
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt="Banner actual"
                    className="mb-2 h-24 w-full rounded-lg object-cover border border-gray-200"
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  required={!isEdit && !bannerUrl}
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-2 text-sm rounded-lg file:mr-4 file:py-2 file:px-4 file:border-0 file:text-xs file:font-bold file:bg-[#0F4C81] file:text-white hover:file:bg-[#C5A059]"
                />
                <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{IMAGE_HELP}</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Póster Vertical (Opcional)
                </label>
                {posterUrl && (
                  <img
                    src={posterUrl}
                    alt="Póster actual"
                    className="mb-2 h-24 w-full rounded-lg object-cover border border-gray-200"
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPosterFile(e.target.files?.[0] || null)}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-2 text-sm rounded-lg file:mr-4 file:py-2 file:px-4 file:border-0 file:text-xs file:font-bold file:bg-[#0F4C81] file:text-white hover:file:bg-[#C5A059]"
                />
                <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{IMAGE_HELP}</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Mapa de Asientos (Opcional)
                </label>
                {mapUrl && (
                  <img
                    src={mapUrl}
                    alt="Mapa actual"
                    className="mb-2 h-24 w-full rounded-lg object-cover border border-gray-200"
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setMapFile(e.target.files?.[0] || null)}
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-2 text-sm rounded-lg file:mr-4 file:py-2 file:px-4 file:border-0 file:text-xs file:font-bold file:bg-[#0F4C81] file:text-white hover:file:bg-[#C5A059]"
                />
                <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{IMAGE_HELP}</p>
              </div>
            </div>
          </div>

          {/* SECCIÓN 6: CONFIGURACIÓN AVANZADA */}
          <div className="bg-white text-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-xl font-display font-black uppercase text-[#0F4C81] mb-6 flex items-center gap-3 border-b-2 border-[#C5A059] pb-3">
              <Star className="w-6 h-6" /> 6. Configuración Avanzada
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2 rounded-xl border-2 border-[#C5A059]/50 bg-[#F4F6FA] p-5">
                <div className="flex items-center gap-2 mb-1">
                  <Wallet className="w-5 h-5 text-[#0F4C81]" />
                  <h3 className="text-sm font-display font-black uppercase tracking-wide text-[#0F4C81]">
                    Reglas de Pago y Acceso
                  </h3>
                </div>
                <p className="mb-4 text-xs font-medium text-slate-500">
                  Define qué formas de pago se muestran en el checkout y si el
                  personal de seguridad debe validar el QR en puerta.
                </p>

                <div className="space-y-3">
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3.5 transition-colors ${
                      allowFullPayment
                        ? "border-[#0F4C81]/40"
                        : "border-gray-200 opacity-80"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={allowFullPayment}
                      onChange={(e) => setAllowFullPayment(e.target.checked)}
                      className="mt-0.5 h-5 w-5 accent-[#0F4C81]"
                    />
                    <span>
                      <span className="block text-sm font-bold text-[#0B1938]">
                        Pago Total (100%)
                      </span>
                      <span className="block text-xs text-slate-500">
                        El cliente paga el monto completo ahora.
                      </span>
                    </span>
                  </label>

                  <div
                    className={`rounded-xl border bg-white p-3.5 transition-colors ${
                      allowCustomPayment
                        ? "border-amber-400/60"
                        : "border-gray-200 opacity-80"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={allowCustomPayment}
                        onChange={(e) => setAllowCustomPayment(e.target.checked)}
                        className="mt-0.5 h-5 w-5 accent-amber-500"
                      />
                      <span>
                        <span className="block text-sm font-bold text-[#0B1938]">
                          Pago Personalizado
                        </span>
                        <span className="block text-xs text-slate-500">
                          El cliente elige cuánto pagar ahora, respetando el
                          porcentaje mínimo.
                        </span>
                      </span>
                    </label>

                    {allowCustomPayment && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-8">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          Porcentaje mínimo
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          value={minCustomPaymentPercent}
                          onChange={(e) =>
                            setMinCustomPaymentPercent(e.target.value)
                          }
                          className="w-20 rounded-lg border border-amber-300 bg-white p-2 text-sm font-bold text-[#0B1938] outline-none focus:border-amber-500"
                        />
                        <span className="text-sm font-bold text-[#0B1938]">%</span>
                        <span className="text-[11px] font-medium text-slate-400">
                          del total de la orden
                        </span>
                      </div>
                    )}
                  </div>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3.5 transition-colors ${
                      allowSplitPayment
                        ? "border-[#0F4C81]/40"
                        : "border-gray-200 opacity-80"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={allowSplitPayment}
                      onChange={(e) => setAllowSplitPayment(e.target.checked)}
                      className="mt-0.5 h-5 w-5 accent-[#0F4C81]"
                    />
                    <span>
                      <span className="block text-sm font-bold text-[#0B1938]">
                        Pago en 2 partes (50%)
                      </span>
                      <span className="block text-xs text-slate-500">
                        El cliente paga la mitad ahora y el saldo en puerta.
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3.5 transition-colors ${
                      allowPayAtEvent
                        ? "border-[#C5A059] bg-[#C5A059]/5"
                        : "border-gray-200 opacity-80"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={allowPayAtEvent}
                      onChange={(e) => setAllowPayAtEvent(e.target.checked)}
                      className="mt-0.5 h-5 w-5 accent-[#C5A059]"
                    />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-bold text-[#0B1938]">
                        <Wallet className="h-4 w-4 text-[#C5A059]" />
                        Reservar y pagar en el evento
                      </span>
                      <span className="block text-xs text-slate-500">
                        El cliente reserva sin pagar online. Cancela el 100% al
                        ingresar; el mozo verá la alerta &ldquo;FALTA PAGO&rdquo; y no
                        entregará consumos hasta cobrar.
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3.5 transition-colors ${
                      requireAccountingValidation
                        ? "border-blue-300"
                        : "border-amber-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={requireAccountingValidation}
                      onChange={(e) =>
                        setRequireAccountingValidation(e.target.checked)
                      }
                      className="mt-0.5 h-5 w-5 accent-[#1D5BFF]"
                    />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-bold text-[#0B1938]">
                        <ClipboardCheck className="h-4 w-4 text-[#1D5BFF]" />
                        Requerir validación de contabilidad
                      </span>
                      <span className="block text-xs text-slate-500">
                        {requireAccountingValidation
                          ? "El admin/coordinador envía el comprobante a contabilidad y luego confirma el pago."
                          : "Sin Paso 1 de contabilidad: el admin/coordinador confirma el pago directamente."}
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3.5 transition-colors ${
                      requireSecurityScan
                        ? "border-emerald-300"
                        : "border-amber-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={requireSecurityScan}
                      onChange={(e) => setRequireSecurityScan(e.target.checked)}
                      className="mt-0.5 h-5 w-5 accent-emerald-600"
                    />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-bold text-[#0B1938]">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        Requerir escaneo de seguridad en puerta
                      </span>
                      <span className="block text-xs text-slate-500">
                        {requireSecurityScan
                          ? "Seguridad valida el QR y el Mozo controla los consumos."
                          : "Seguridad no valida: el Mozo será el único filtro de acceso."}
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Artistas Invitados
                </label>
                <input
                  name="artists"
                  defaultValue={initialData?.artists ?? ""}
                  placeholder="Ej: Marco Hurtado"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
              <div className="md:col-span-2 bg-[#F4F6FA] p-4 rounded-lg border border-gray-200">
                <p className="text-xs font-bold text-[#0F4C81] uppercase mb-3">
                  Early Pass (Opcional)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                      Descripción del Pase
                    </label>
                    <textarea
                      name="earlyPassInfo"
                      defaultValue={initialData?.earlyPassInfo ?? ""}
                      rows={2}
                      className="w-full bg-white border border-gray-200 p-2 text-sm rounded"
                      placeholder="Acceso anticipado + Copa de bienvenida..."
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                      Precio del Pase (S/)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      name="earlyPassPrice"
                      defaultValue={initialData?.earlyPassPrice ?? ""}
                      className="w-full bg-white border border-gray-200 p-2 text-sm rounded"
                      placeholder="50.00"
                    />
                  </div>
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Reglas de Compra
                </label>
                <textarea
                  name="rulesText"
                  defaultValue={initialData?.rulesText ?? ""}
                  rows={2}
                  placeholder="Máximo 6 entradas por persona..."
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Métodos de Pago
                </label>
                <textarea
                  name="paymentInfo"
                  defaultValue={initialData?.paymentInfo ?? ""}
                  rows={2}
                  placeholder="Yape, Plin, Transferencia..."
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Términos y Condiciones
                </label>
                <textarea
                  name="termsAndConditions"
                  defaultValue={initialData?.termsAndConditions ?? ""}
                  rows={3}
                  placeholder="El evento se realizará bajo cualquier condición climática..."
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
                <input
                  type="hidden"
                  name="termsText"
                  defaultValue={initialData?.termsText ?? ""}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Organizador / Producido por
                </label>
                <input
                  name="organizerInfo"
                  defaultValue={initialData?.organizerInfo ?? ""}
                  placeholder="Ej: GHL Lago Titicaca"
                  className="w-full bg-[#F4F6FA] border border-gray-200 p-3.5 text-gray-900 focus:border-[#0F4C81] outline-none font-medium rounded-lg"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#0F4C81] hover:bg-[#C5A059] text-white font-bold py-5 uppercase tracking-widest text-sm transition-all shadow-lg disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading
              ? "Guardando..."
              : isEdit
              ? "Guardar Cambios del Evento"
              : "Publicar Evento Completo"}
          </button>
        </form>
      </div>

      {/* MODAL RESUMEN DE RESERVAS */}
      {summaryOpen && reservationSummary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={() => setSummaryOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-display font-black uppercase tracking-tight text-[#0B1938]">
                  Resumen de Reservas
                </h3>
                <p className="mt-1 text-sm text-slate-500">{initialData?.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                className="rounded-lg border border-gray-200 p-1.5 text-slate-400 hover:text-red-500"
                aria-label="Cerrar resumen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-gray-200 bg-[#F4F6FA] p-3 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Órdenes
                </p>
                <p className="mt-1 text-2xl font-display font-black text-[#0B1938]">
                  {reservationSummary.totalOrders}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-[#F4F6FA] p-3 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tickets
                </p>
                <p className="mt-1 text-2xl font-display font-black text-[#0B1938]">
                  {reservationSummary.tickets}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-[#F4F6FA] p-3 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Recaudado
                </p>
                <p className="mt-1 text-lg font-display font-black text-[#0B1938]">
                  S/ {reservationSummary.revenue.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {summaryRows.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">Aún no hay órdenes para este evento.</p>
              ) : (
                summaryRows.map((row) => (
                  <div key={row.status} className="flex items-center justify-between p-3.5">
                    <span className="text-sm font-medium text-slate-600">{row.label}</span>
                    <span className="font-mono text-sm font-bold text-[#0B1938]">
                      {row.count}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL HABILITAR MÁS ENTRADAS */}
      {capacityModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={() => {
            if (!enablingSeats) setCapacityModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-display font-black uppercase tracking-tight text-[#0B1938]">
                  Habilitar más entradas
                </h3>
                <p className="mt-1 text-sm text-slate-500">{initialData?.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setCapacityModalOpen(false)}
                disabled={enablingSeats}
                className="rounded-lg border border-gray-200 p-1.5 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label
              htmlFor="addedCapacity"
              className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2"
            >
              ¿Cuántas entradas extra deseas habilitar?
            </label>
            <input
              id="addedCapacity"
              type="number"
              min={1}
              step={1}
              value={addedCapacity}
              onChange={(event) => setAddedCapacity(event.target.value)}
              autoFocus
              className="w-full rounded-xl border border-gray-200 bg-[#F4F6FA] p-3.5 text-lg font-bold text-gray-900 outline-none focus:border-[#0F4C81]"
            />

            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium leading-relaxed text-emerald-800">
              <p>
                Aforo actual: <strong>{initialMaxCapacity}</strong> · Tickets vendidos:{" "}
                <strong>{soldTickets}</strong>
              </p>
              <p className="mt-1">
                Nuevo aforo máximo:{" "}
                <strong>
                  {initialMaxCapacity + Math.max(0, Number(addedCapacity) || 0)}
                </strong>
                . El evento volverá a estar a la venta (PUBLISHED) y quedará
                registrado en auditoría.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setCapacityModalOpen(false)}
                disabled={enablingSeats}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleEnableMoreSeats}
                disabled={enablingSeats}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 min-h-[44px]"
              >
                {enablingSeats ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {enablingSeats ? "Habilitando..." : "Habilitar entradas"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL EDITAR DETALLES DEL PRODUCTO */}
      {editingProduct && selectedProducts[editingProduct.id] && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-md sm:items-center sm:p-4"
          onClick={() => setEditingProduct(null)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-[#0F4C81]/10 p-2 text-[#0F4C81]">
                    <Pencil className="h-4 w-4" />
                  </span>
                  <h3 className="text-lg font-display font-black uppercase tracking-tight text-[#0B1938]">
                    Editar producto
                  </h3>
                </div>
                <p className="mt-2 truncate text-sm font-bold text-slate-700">
                  {editingProduct.name}
                </p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Precio base: S/ {editingProduct.basePrice}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="shrink-0 rounded-lg border border-gray-200 p-1.5 text-slate-400 hover:text-red-500"
                aria-label="Cerrar edición del producto"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="product-visible-name"
                  className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-gray-500"
                >
                  Nombre visible en la web
                </label>
                <input
                  id="product-visible-name"
                  type="text"
                  value={selectedProducts[editingProduct.id]?.name ?? ""}
                  onChange={(e) =>
                    handleProductNameChange(editingProduct.id, e.target.value)
                  }
                  maxLength={120}
                  placeholder={editingProduct.name}
                  className="w-full rounded-lg border border-gray-300 p-2.5 text-sm font-semibold text-[#0B1938] outline-none focus:border-[#C5A059]"
                />
              </div>

              <div>
                <label
                  htmlFor="product-visible-description"
                  className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-gray-500"
                >
                  Descripción visible en la web
                </label>
                <textarea
                  id="product-visible-description"
                  rows={3}
                  value={selectedProducts[editingProduct.id]?.description ?? ""}
                  onChange={(e) =>
                    handleProductDescriptionChange(
                      editingProduct.id,
                      e.target.value
                    )
                  }
                  maxLength={500}
                  placeholder="Describe este producto para la carta del evento."
                  className="w-full resize-none rounded-lg border border-gray-300 p-2.5 text-xs text-gray-700 outline-none focus:border-[#C5A059]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="product-stock"
                    className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-gray-500"
                  >
                    Stock disponible
                  </label>
                  <input
                    id="product-stock"
                    type="number"
                    min={0}
                    step={1}
                    value={selectedProducts[editingProduct.id]?.stock ?? ""}
                    onChange={(e) =>
                      handleProductStockChange(editingProduct.id, e.target.value)
                    }
                    placeholder="∞ ilimitado"
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm font-bold text-[#0F4C81] outline-none focus:border-[#C5A059]"
                  />
                  {isEdit &&
                    isZeroStock(selectedProducts[editingProduct.id]?.stock) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddedStock("20");
                          setStockModal({
                            targetType: "PRODUCT",
                            catalogItemId: editingProduct.id,
                            label: editingProduct.name,
                          });
                        }}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-emerald-700"
                      >
                        <Plus className="w-3.5 h-3.5" /> Añadir más stock
                      </button>
                    )}
                </div>

                <div>
                  <label
                    htmlFor="product-category"
                    className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-gray-500"
                  >
                    Categoría / estación
                  </label>
                  <select
                    id="product-category"
                    value={
                      selectedProducts[editingProduct.id]?.section === NO_CATEGORY
                        ? ""
                        : selectedProducts[editingProduct.id]?.section ?? ""
                    }
                    onChange={(e) =>
                      handleProductSectionChange(editingProduct.id, e.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm text-gray-700 outline-none focus:border-[#C5A059]"
                  >
                    <option value="">Sin categoría</option>
                    {categoryOptions.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10px] leading-relaxed text-slate-400">
                Los cambios se aplican al guardar el evento.
              </p>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F4C81] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#C5A059]"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ELIMINAR CATEGORÍA */}
      {pendingDeleteCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={() => setPendingDeleteCategory(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-display font-black uppercase tracking-tight text-[#0B1938]">
                  Eliminar categoría
                </h3>
                <p className="mt-1 text-sm font-bold text-slate-600">
                  {pendingDeleteCategoryLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteCategory(null)}
                className="rounded-lg border border-gray-200 p-1.5 text-slate-400 hover:text-red-500"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium leading-relaxed text-amber-800">
              {pendingDeleteCategoryCount > 0 ? (
                <p>
                  {pendingDeleteCategoryCount === 1
                    ? "1 producto pasará"
                    : `${pendingDeleteCategoryCount} productos pasarán`}{" "}
                  a la categoría «Sin categoría». Ningún producto se elimina.
                </p>
              ) : (
                <p>
                  Esta categoría no tiene productos asignados. Se quitará de la
                  lista de estaciones del evento.
                </p>
              )}
              <p className="mt-1">
                Guarda los cambios para actualizar la página pública.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setPendingDeleteCategory(null)}
                className="min-h-[44px] rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmRemoveCategory}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-red-700"
              >
                <Trash2 className="w-4 h-4" /> Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AÑADIR MÁS STOCK (KERMÉS / INVENTARIO) */}
      {stockModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={() => {
            if (!addingStock) setStockModal(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-display font-black uppercase tracking-tight text-[#0B1938]">
                  Añadir más stock
                </h3>
                <p className="mt-1 text-sm text-slate-500">{stockModal.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setStockModal(null)}
                disabled={addingStock}
                className="rounded-lg border border-gray-200 p-1.5 text-slate-400 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label
              htmlFor="addedStock"
              className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-500"
            >
              ¿Cuántas unidades extra deseas añadir?
            </label>
            <input
              id="addedStock"
              type="number"
              min={1}
              step={1}
              value={addedStock}
              onChange={(event) => setAddedStock(event.target.value)}
              autoFocus
              className="w-full rounded-xl border border-gray-200 bg-[#F4F6FA] p-3.5 text-lg font-bold text-gray-900 outline-none focus:border-[#0F4C81]"
            />

            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium leading-relaxed text-emerald-800">
              <p>
                {stockModal.targetType === "CATEGORY"
                  ? "El stock de la categoría"
                  : "El stock del ítem"}{" "}
                se sumará a las unidades actuales y quedará disponible en la
                página pública.
              </p>
              <p className="mt-1">
                La operación se registra en InventoryLog con fecha y hora de
                Lima.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setStockModal(null)}
                disabled={addingStock}
                className="min-h-[44px] rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleAddMoreStock}
                disabled={addingStock}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {addingStock ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {addingStock ? "Añadiendo..." : "Añadir stock"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
