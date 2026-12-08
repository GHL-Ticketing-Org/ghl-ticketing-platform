// components/ticketing/CheckoutModal.tsx
"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useSession, signIn } from "next-auth/react";
import {
  X,
  Plus,
  Minus,
  Ticket,
  ShoppingBag,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Utensils,
  Coffee,
  Wine,
  CakeSlice,
  Pizza,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
  Users,
  User,
  LogIn,
  UserPlus,
  Loader2,
  ArrowLeft,
  Lock,
  Wallet,
  Percent,
} from "lucide-react";
import { formatPrice, isValidPassword, PASSWORD_ERROR_MESSAGE } from "@/lib/utils";
import { buildCustomerOrderMessage } from "@/lib/payment-proof-message";
import { getCategoryLabel } from "@/lib/category-labels";
import { PUBLIC_WHATSAPP } from "@/lib/contact";

// ============================================================
// ICONO OFICIAL DE WHATSAPP (Simple Icons, 24x24)
// ============================================================
function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

// ============================================================
// ICONOS POR CATEGORÍA
// ============================================================
const getCategoryIcon = (category: string) => {
  const cat = category.toUpperCase();
  if (cat.includes("BEBIDA") || cat.includes("COCTEL") || cat.includes("VINO")) {
    return <Wine className="w-5 h-5 text-[#0F4C81]" />;
  }
  if (cat.includes("POSTRE") || cat.includes("CAFE")) {
    return <CakeSlice className="w-5 h-5 text-[#0F4C81]" />;
  }
  if (cat.includes("ENTRADA") || cat.includes("FONDO") || cat.includes("PLATO") || cat.includes("MENU") || cat.includes("PACHAMANCA")) {
    return <Utensils className="w-5 h-5 text-[#0F4C81]" />;
  }
  if (cat.includes("SNACK") || cat.includes("PIZZA")) {
    return <Pizza className="w-5 h-5 text-[#0F4C81]" />;
  }
  if (cat.includes("ADDON") || cat.includes("EXTRA")) {
    return <Sparkles className="w-5 h-5 text-[#0F4C81]" />;
  }
  return <Coffee className="w-5 h-5 text-[#0F4C81]" />;
};

// ============================================================
// TIPOS
// ============================================================
type IncludedItem = {
  name: string;
  description: string;
};

type Zone = {
  id: string;
  name: string;
  price: number;
  prices?: Record<string, number>;
  capacity: number;
  soldCount: number;
  presalePrice?: number | null;
  presaleEndsAt?: string | Date | null;
  isCollaboratorOnly?: boolean;
  collaboratorPrice?: number | null;
  includedItems?: IncludedItem[] | null;
};

type AddOn = {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  collaboratorPrice?: number | null;
  stock: number;
  type: string;
};

type AccessModel = "TICKETED" | "FREE_ENTRY" | "RESERVATION";

type AppliedDiscount = {
  code: string;
  type: "PERCENTAGE" | "FIXED";
  value: number;
  appliesTo: "TICKETS" | "ITEMS" | "BOTH";
};

interface CheckoutModalProps {
  eventId: string;
  eventTitle?: string;
  accessModel?: AccessModel;
  zones: Zone[];
  products: AddOn[];
  whatsappNumber?: string;
  triggerText?: string;
  className?: string;
  /** Contenido personalizado del disparador (p. ej. una tarjeta de producto). */
  children?: React.ReactNode;
  /** Etiqueta accesible para el disparador personalizado. */
  triggerAriaLabel?: string;
  allowFullPayment?: boolean;
  allowCustomPayment?: boolean;
  minCustomPaymentPercent?: number;
  allowSplitPayment?: boolean;
  allowPayAtEvent?: boolean;
  requireAccountingValidation?: boolean;
  hasCollaboratorCode?: boolean;
  hasPublicDiscountCode?: boolean;
}

// ============================================================
// HELPERS
// ============================================================
const isPresaleActive = (zone: Zone): boolean => {
  if (!zone.presalePrice || !zone.presaleEndsAt) return false;
  return new Date() < new Date(zone.presaleEndsAt);
};

const getActivePrice = (zone: Zone, isCollaborator = false): number => {
  if (
    isCollaborator &&
    zone.collaboratorPrice !== null &&
    zone.collaboratorPrice !== undefined
  ) {
    return zone.collaboratorPrice;
  }
  return isPresaleActive(zone) && zone.presalePrice ? zone.presalePrice : zone.price;
};

const getProductPrice = (product: AddOn, isCollaborator = false): number => {
  if (
    isCollaborator &&
    product.collaboratorPrice !== null &&
    product.collaboratorPrice !== undefined
  ) {
    return product.collaboratorPrice;
  }
  return product.price;
};

// Mensaje único de bloqueo para cuentas de staff.
const STAFF_BLOCK_MESSAGE =
  "Tu cuenta es de Personal Autorizado. Para comprar entradas, debes usar una cuenta de cliente (Consumer).";

export default function CheckoutModal({
  eventId,
  eventTitle,
  accessModel = "TICKETED",
  zones,
  products,
  whatsappNumber,
  triggerText,
  className,
  children,
  triggerAriaLabel,
  allowFullPayment = true,
  allowCustomPayment = true,
  minCustomPaymentPercent = 20,
  allowSplitPayment = false,
  allowPayAtEvent = false,
  requireAccountingValidation = true,
  hasCollaboratorCode = false,
  hasPublicDiscountCode = false,
}: CheckoutModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedZones, setSelectedZones] = useState<Record<string, number>>({});
  const [selectedPriceTier, setSelectedPriceTier] = useState<Record<string, string>>({});
  const [selectedProducts, setSelectedProducts] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [orderCode, setOrderCode] = useState<string | null>(null);
  // Código de colaborador: desbloquea zonas e ítems exclusivos.
  const [collaboratorCodeInput, setCollaboratorCodeInput] = useState("");
  const [appliedCollaboratorCode, setAppliedCollaboratorCode] = useState<
    string | null
  >(null);
  const [collaboratorCodeError, setCollaboratorCodeError] = useState<
    string | null
  >(null);
  const [isApplyingCode, setIsApplyingCode] = useState(false);
  // Código de descuento: aplica un porcentaje o monto fijo al subtotal.
  const [discountCodeInput, setDiscountCodeInput] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<AppliedDiscount | null>(
    null
  );
  const [discountCodeError, setDiscountCodeError] = useState<string | null>(
    null
  );
  const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);
  // Enlace seguro de la orden (para "Ver mi reserva").
  const [orderUrl, setOrderUrl] = useState<string | null>(null);
  const [paymentType, setPaymentType] = useState<"FULL" | "HALF" | "CUSTOM" | "EVENT">("FULL");
  const [customAmountInput, setCustomAmountInput] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [openIncludedItems, setOpenIncludedItems] = useState<Record<string, boolean>>({});
  // Descripciones de productos desplegadas (acordeón en móvil y escritorio).
  const [openProductDescriptions, setOpenProductDescriptions] = useState<
    Record<string, boolean>
  >({});
  // Nombres de asistentes por zona: { [zoneId]: ["Juan Pérez", "María López", ...] }
  const [attendeeNames, setAttendeeNames] = useState<Record<string, string[]>>({});

  // ── Flujo de decisión al confirmar el pedido ──
  // options → login | register → otp
  const [decisionStep, setDecisionStep] = useState<
    null | "options" | "login" | "register" | "otp"
  >(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [miniLogin, setMiniLogin] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [registration, setRegistration] = useState({
    password: "",
    confirmPassword: "",
    birthDate: "",
  });
  const [otpCode, setOtpCode] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);

  const { data: session, update } = useSession();

  // Roles de staff: no pueden comprar. Solo CONSUMER (o invitado sin sesión) compra.
  const sessionRole = (session?.user as { role?: string } | undefined)?.role;
  const isStaff = Boolean(session?.user && sessionRole !== "CONSUMER");

  // Precios de colaborador activos solo cuando el código fue validado.
  const collaboratorCodesEnabled = hasCollaboratorCode === true;
  const discountCodesEnabled = hasPublicDiscountCode === true;
  const isCollaborator =
    collaboratorCodesEnabled && Boolean(appliedCollaboratorCode);
  const visibleZones = useMemo(
    () => zones.filter((zone) => !zone.isCollaboratorOnly || isCollaborator),
    [zones, isCollaborator]
  );

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    document: "",
  });

  // Prellenado de datos si el usuario esta logueado (solo consumidores)
  useEffect(() => {
    if (session?.user && isOpen) {
      const u = session.user as any;
      if (u.role !== "CONSUMER") {
        // Staff: no prellenamos ni mostramos datos de comprador.
        setFormData({ name: "", email: "", phone: "", document: "" });
        return;
      }
      setFormData((prev) => ({
        name: prev.name || u.name || "",
        email: prev.email || u.email || "",
        phone: prev.phone || u.phone || "",
        document: prev.document || u.documentId || "",
      }));

      // Si falta telefono o DNI en la sesion actual, consultar perfil
      if (!u.phone || !u.documentId) {
        fetch("/api/user/profile")
          .then((res) => (res.ok ? res.json() : null))
          .then((profile) => {
            if (profile) {
              setFormData((prev) => ({
                name: prev.name || profile.name || "",
                email: prev.email || profile.email || "",
                phone: prev.phone || profile.phone || "",
                document: prev.document || profile.documentId || "",
              }));
            }
          })
          .catch(() => {});
      }
    }
  }, [session, isOpen]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      setErrorApi(null);
      setValidationError(null);
      setIdempotencyKey(crypto.randomUUID());
    } else {
      document.body.style.overflow = "unset";
      const timer = setTimeout(() => {
        setIsSuccess(false);
        setSelectedZones({});
        setSelectedProducts({});
        setSelectedPriceTier({});
        setOpenIncludedItems({});
        setAttendeeNames({});
        setDecisionStep(null);
        setDecisionError(null);
        setMiniLogin(false);
        setLoginForm({ email: "", password: "" });
        setLoginError(null);
        setRegistration({ password: "", confirmPassword: "", birthDate: "" });
        setOtpCode("");
        setOtpToken("");
        setDevOtp(null);
        setCollaboratorCodeInput("");
        setAppliedCollaboratorCode(null);
        setCollaboratorCodeError(null);
        setDiscountCodeInput("");
        setAppliedDiscount(null);
        setDiscountCodeError(null);
        if (session?.user && (session.user as any).role === "CONSUMER") {
          const u = session.user as any;
          setFormData({
            name: u.name || "",
            email: u.email || "",
            phone: u.phone || "",
            document: u.documentId || "",
          });
        } else {
          setFormData({ name: "", email: "", phone: "", document: "" });
        }
        setOrderCode(null);
        setOrderUrl(null);
        setPaymentType("FULL");
        setCustomAmountInput("");
      }, 300);
      return () => clearTimeout(timer);
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen, session]);

  // ============================================================
  // CÁLCULO DE PRECIOS
  // ============================================================
  const zoneTotal = useMemo(() => {
    return Object.entries(selectedZones).reduce((acc, [id, qty]) => {
      if (qty <= 0) return acc;
      const zone = visibleZones.find((z) => z.id === id);
      if (!zone) return acc;
      let unitPrice = getActivePrice(zone, isCollaborator);
      const collaboratorPriceActive =
        isCollaborator &&
        zone.collaboratorPrice !== null &&
        zone.collaboratorPrice !== undefined;
      const tier = selectedPriceTier[id];
      if (
        !collaboratorPriceActive &&
        tier &&
        zone.prices &&
        zone.prices[tier] !== undefined
      ) {
        unitPrice = zone.prices[tier];
      }
      return acc + unitPrice * qty;
    }, 0);
  }, [selectedZones, selectedPriceTier, visibleZones, isCollaborator]);

  const productTotal = useMemo(() => {
    return Object.entries(selectedProducts).reduce((acc, [id, qty]) => {
      if (qty <= 0) return acc;
      const product = products.find((p) => p.id === id);
      return acc + (product ? getProductPrice(product, isCollaborator) * qty : 0);
    }, 0);
  }, [selectedProducts, products, isCollaborator]);

  const subtotal = useMemo(
    () => zoneTotal + productTotal,
    [zoneTotal, productTotal]
  );

  // El descuento se previsualiza en el navegador, pero el servidor siempre
  // recalcula el monto sobre los precios reales antes de crear la orden.
  const discountAmount = useMemo(() => {
    if (!discountCodesEnabled || !appliedDiscount) return 0;
    const base =
      appliedDiscount.appliesTo === "TICKETS"
        ? zoneTotal
        : appliedDiscount.appliesTo === "ITEMS"
        ? productTotal
        : subtotal;
    if (base <= 0) return 0;
    const raw =
      appliedDiscount.type === "PERCENTAGE"
        ? base * (appliedDiscount.value / 100)
        : appliedDiscount.value;
    return Math.round(Math.min(Math.max(raw, 0), base) * 100) / 100;
  }, [
    appliedDiscount,
    discountCodesEnabled,
    zoneTotal,
    productTotal,
    subtotal,
  ]);

  const total = useMemo(
    () => Math.round(Math.max(subtotal - discountAmount, 0) * 100) / 100,
    [subtotal, discountAmount]
  );

  // ── Reglas de pago configuradas en el evento ──────────────
  const fullPaymentEnabled = allowFullPayment !== false;
  const customPaymentEnabled = allowCustomPayment !== false;
  const splitPaymentEnabled = allowSplitPayment === true;
  const payAtEventEnabled = allowPayAtEvent === true;
  const minCustomPercent = Math.min(
    Math.max(Math.round(Number(minCustomPaymentPercent) || 20), 1),
    100
  );
  const enabledPaymentOptions = [
    fullPaymentEnabled ? "FULL" : null,
    splitPaymentEnabled ? "HALF" : null,
    customPaymentEnabled ? "CUSTOM" : null,
    payAtEventEnabled ? "EVENT" : null,
  ].filter(Boolean) as Array<"FULL" | "HALF" | "CUSTOM" | "EVENT">;
  const paymentOptionCount = enabledPaymentOptions.length;
  const defaultPaymentType: "FULL" | "HALF" | "CUSTOM" | "EVENT" =
    enabledPaymentOptions[0] ?? "FULL";

  // Si el evento no habilita la opción elegida, migramos a una válida.
  useEffect(() => {
    if (!enabledPaymentOptions.includes(paymentType)) {
      setPaymentType(defaultPaymentType);
    }
  }, [paymentType, defaultPaymentType, enabledPaymentOptions]);

  // Monto a cobrar ahora: 100%, adelanto del 50% o monto personalizado.
  const minimumCustomPayment = useMemo(
    () => Math.round(total * (minCustomPercent / 100) * 100) / 100,
    [total, minCustomPercent]
  );
  const customAmountValue = Number(customAmountInput);
  const hasCustomAmount =
    customAmountInput.trim() !== "" && Number.isFinite(customAmountValue);

  const customAmountError = useMemo(() => {
    if (paymentType !== "CUSTOM") return null;
    if (!customAmountInput.trim()) {
      return "Ingresa el monto que vas a pagar.";
    }
    if (!Number.isFinite(customAmountValue)) {
      return "Ingresa un monto válido.";
    }
    if (customAmountValue < minimumCustomPayment) {
      return `El pago mínimo debe ser el ${minCustomPercent}% del total (S/ ${minimumCustomPayment.toFixed(2)})`;
    }
    if (customAmountValue > total) {
      return `El monto no puede superar el total (S/ ${total.toFixed(2)})`;
    }
    return null;
  }, [
    paymentType,
    customAmountInput,
    customAmountValue,
    minimumCustomPayment,
    minCustomPercent,
    total,
  ]);

  const amountDue = useMemo(() => {
    if (paymentType === "EVENT") return 0;
    if (paymentType === "HALF") return Math.round((total / 2) * 100) / 100;
    if (paymentType === "CUSTOM") {
      return hasCustomAmount
        ? Math.min(Math.max(customAmountValue, 0), total)
        : 0;
    }
    return total;
  }, [paymentType, total, hasCustomAmount, customAmountValue]);
  const pendingBalance = useMemo(
    () => Math.max(Math.round((total - amountDue) * 100) / 100, 0),
    [total, amountDue]
  );

  const totalItems = useMemo(() => {
    const zonesCount = Object.values(selectedZones).reduce((a, b) => a + b, 0);
    const productsCount = Object.values(selectedProducts).reduce((a, b) => a + b, 0);
    return zonesCount + productsCount;
  }, [selectedZones, selectedProducts]);

  const totalZoneTickets = useMemo(() => {
    return Object.values(selectedZones).reduce((a, b) => a + b, 0);
  }, [selectedZones]);

  // Agrupar productos por categoría (para Kermés)
  const groupedProducts = useMemo(() => {
    const groups: Record<string, AddOn[]> = {};
    products.forEach((p) => {
      const cat = p.type || "OTROS";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    });
    return groups;
  }, [products]);

  // ============================================================
  // HANDLERS
  // ============================================================
  const updateQuantity = useCallback(
    (type: "zone" | "product", id: string, delta: number) => {
      setErrorApi(null);
      setValidationError(null);
      const setter = type === "zone" ? setSelectedZones : setSelectedProducts;

      setter((prev) => {
        const current = prev[id] || 0;
        const next = Math.max(0, current + delta);

        if (type === "zone" && next > 0) {
          const zone = zones.find((z) => z.id === id);
          const available = zone ? Math.max(zone.capacity - zone.soldCount, 0) : 0;
          if (next > available) return prev;

          if (zone?.prices && Object.keys(zone.prices).length > 0 && !selectedPriceTier[id]) {
            const firstTier = Object.keys(zone.prices)[0];
            setSelectedPriceTier((prevTier) => ({ ...prevTier, [id]: firstTier }));
          }
        }

        if (type === "product" && next > 0) {
          const product = products.find((p) => p.id === id);
          const available = Math.max(Number(product?.stock ?? 0), 0);
          if (product && next > available) return prev;
        }

        // Sincronizar array de nombres de asistentes para tickets
        if (type === "zone") {
          setAttendeeNames((prevNames) => {
            if (next === 0) {
              const copy = { ...prevNames };
              delete copy[id];
              return copy;
            }
            const currentList = prevNames[id] || [];
            const updated = Array.from({ length: next }, (_, idx) => currentList[idx] || "");
            return { ...prevNames, [id]: updated };
          });
        }

        return { ...prev, [id]: next };
      });
    },
    [zones, selectedPriceTier, products]
  );

  const handleAttendeeNameChange = useCallback((zoneId: string, index: number, value: string) => {
    setAttendeeNames((prev) => {
      const currentList = [...(prev[zoneId] || [])];
      currentList[index] = value;
      return { ...prev, [zoneId]: currentList };
    });
    setValidationError(null);
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setValidationError(null);
  }, []);

  const toggleIncludedItems = (zoneId: string) => {
    setOpenIncludedItems((prev) => ({ ...prev, [zoneId]: !prev[zoneId] }));
  };

  // Valida el código contra el servidor: el código real nunca se expone.
  const applyCollaboratorCode = useCallback(async () => {
    const code = collaboratorCodeInput.trim();
    if (!code) {
      setCollaboratorCodeError("Ingresa tu código de colaborador.");
      return;
    }

    setIsApplyingCode(true);
    setCollaboratorCodeError(null);
    try {
      const res = await fetch("/api/checkout/collaborator-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, code }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.valid) {
        setAppliedCollaboratorCode(null);
        setCollaboratorCodeError(
          data?.error || "Código de colaborador inválido."
        );
        return;
      }

      setAppliedCollaboratorCode(code);
      setValidationError(null);
    } catch {
      setCollaboratorCodeError(
        "No se pudo validar el código. Intenta de nuevo."
      );
    } finally {
      setIsApplyingCode(false);
    }
  }, [collaboratorCodeInput, eventId]);

  const removeCollaboratorCode = useCallback(() => {
    setAppliedCollaboratorCode(null);
    setCollaboratorCodeInput("");
    setCollaboratorCodeError(null);
    // Las zonas exclusivas vuelven a ocultarse: limpiamos su selección.
    setSelectedZones((prev) => {
      const next = { ...prev };
      zones.forEach((zone) => {
        if (zone.isCollaboratorOnly) delete next[zone.id];
      });
      return next;
    });
    setSelectedPriceTier((prev) => {
      const next = { ...prev };
      zones.forEach((zone) => {
        if (zone.isCollaboratorOnly) delete next[zone.id];
      });
      return next;
    });
  }, [zones]);

  // Valida el código de descuento contra el servidor. El monto final se
  // recalcula en /api/checkout al confirmar la compra.
  const applyDiscountCode = useCallback(async () => {
    const code = discountCodeInput.trim();
    if (!code) {
      setDiscountCodeError("Ingresa tu código de descuento.");
      return;
    }

    setIsApplyingDiscount(true);
    setDiscountCodeError(null);
    try {
      const res = await fetch("/api/checkout/discount-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, code }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.valid) {
        setAppliedDiscount(null);
        setDiscountCodeError(data?.error || "Código de descuento inválido.");
        return;
      }

      setAppliedDiscount({
        code,
        type: data.discountType === "FIXED" ? "FIXED" : "PERCENTAGE",
        value: Number(data.discountValue) || 0,
        appliesTo:
          data.discountAppliesTo === "TICKETS" ||
          data.discountAppliesTo === "ITEMS"
            ? data.discountAppliesTo
            : "BOTH",
      });
      setValidationError(null);
    } catch {
      setDiscountCodeError(
        "No se pudo validar el descuento. Intenta de nuevo."
      );
    } finally {
      setIsApplyingDiscount(false);
    }
  }, [discountCodeInput, eventId]);

  const removeDiscountCode = useCallback(() => {
    setAppliedDiscount(null);
    setDiscountCodeInput("");
    setDiscountCodeError(null);
  }, []);

  // Construye los ítems del pedido. La primera entrada siempre es del
  // titular (comprador); solo los acompañantes extra viajan como nombres.
  const buildItems = useCallback(() => {
    const itemsToApi: any[] = [];
    let isFirstTicketPayload = true;

    Object.entries(selectedZones).forEach(([id, qty]) => {
      if (qty > 0) {
        const names: string[] = [];
        for (let i = 0; i < qty; i++) {
          if (isFirstTicketPayload) {
            names.push(formData.name.trim());
            isFirstTicketPayload = false;
          } else {
            const raw = attendeeNames[id]?.[i]?.trim();
            names.push(raw || `Acompañante ${i + 1}`);
          }
        }

        itemsToApi.push({
          zoneId: id,
          quantity: qty,
          type: "TICKET",
          priceType: selectedPriceTier[id] || "general",
          attendeeNames: names,
        });
      }
    });

    Object.entries(selectedProducts).forEach(([id, qty]) => {
      if (qty > 0) {
        itemsToApi.push({ productId: id, quantity: qty, type: "PRODUCT" });
      }
    });

    return itemsToApi;
  }, [selectedZones, selectedProducts, selectedPriceTier, attendeeNames, formData.name]);

  // Único punto que realmente crea la orden. mode define cómo se vincula.
  const finalizeOrder = useCallback(
    async (
      mode: "guest" | "existing" | "register",
      extra?: {
        registration?: { password: string; birthDate: string };
        otp?: { token: string; code: string };
      },
      buyerOverride?: typeof formData
    ) => {
      const buyer = buyerOverride ?? formData;

      if (isStaff) {
        setErrorApi(STAFF_BLOCK_MESSAGE);
        setDecisionError(STAFF_BLOCK_MESSAGE);
        return;
      }

      setIsSubmitting(true);
      setErrorApi(null);
      setDecisionError(null);

      try {
        const response = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId,
            buyer,
            items: buildItems(),
            idempotencyKey,
            mode,
            paymentType,
            customAmount:
              paymentType === "CUSTOM" ? Number(customAmountInput) : undefined,
            collaboratorCode: collaboratorCodesEnabled
              ? appliedCollaboratorCode || undefined
              : undefined,
            discountCode: discountCodesEnabled
              ? appliedDiscount?.code || undefined
              : undefined,
            registration: extra?.registration,
            otp: extra?.otp,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Error al procesar la compra.");
        }

        setOrderCode(data.orderCode);
        setOrderUrl(typeof data.orderUrl === "string" ? data.orderUrl : null);
        setDecisionStep(null);
        setIsSuccess(true);
      } catch (error: any) {
        const message = error.message || "Ocurrió un error inesperado. Intenta de nuevo.";
        setErrorApi(message);
        setDecisionError(message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [eventId, formData, buildItems, idempotencyKey, isStaff, paymentType, customAmountInput, appliedCollaboratorCode, appliedDiscount]
  );

  // Toma los datos del perfil para autocompletar el formulario.
  const fetchBuyerProfile = useCallback(
    async (sessionUser?: any) => {
      let profile: any = null;
      try {
        const res = await fetch("/api/user/profile");
        if (res.ok) profile = await res.json();
      } catch {
        // Silencioso: usamos lo que haya en la sesión.
      }

      return {
        name: profile?.name || sessionUser?.name || formData.name || "",
        email: profile?.email || sessionUser?.email || formData.email || "",
        phone: profile?.phone || sessionUser?.phone || formData.phone || "",
        document:
          profile?.documentId || sessionUser?.documentId || formData.document || "",
      };
    },
    [formData]
  );

  // Mini-login (también usado desde el modal de decisión).
  const handleLogin = useCallback(
    async (continueOrder: boolean) => {
      setLoginError(null);

      if (!loginForm.email.trim() || !loginForm.password) {
        setLoginError("Ingresa tu correo y contraseña.");
        return;
      }

      setIsLoggingIn(true);
      try {
        const res = await signIn("credentials", {
          email: loginForm.email.trim(),
          password: loginForm.password,
          redirect: false,
        });

        if (!res || res.error) {
          setLoginError("Correo o contraseña incorrectos.");
          return;
        }

        let sessionUser: any = undefined;
        try {
          const updated = await update();
          sessionUser = (updated as any)?.user;
        } catch {
          // La sesión se refresca igual en el siguiente render.
        }

        // Si el login corresponde a staff, no se permite continuar la compra.
        if (sessionUser?.role && sessionUser.role !== "CONSUMER") {
          setLoginError(STAFF_BLOCK_MESSAGE);
          setDecisionError(STAFF_BLOCK_MESSAGE);
          return;
        }

        const buyer = await fetchBuyerProfile(sessionUser);
        setFormData(buyer);
        setMiniLogin(false);

        if (continueOrder) {
          if (!buyer.name.trim() || !buyer.email.trim() || !buyer.phone.trim() || !buyer.document.trim()) {
            setDecisionError(
              "Tu cuenta no tiene teléfono o DNI registrados. Complétalos para continuar."
            );
            return;
          }
          await finalizeOrder("existing", undefined, buyer);
        }
      } catch {
        setLoginError("No pudimos iniciar sesión. Intenta de nuevo.");
      } finally {
        setIsLoggingIn(false);
      }
    },
    [loginForm, update, fetchBuyerProfile, finalizeOrder]
  );

  // Paso 1 del registro: validar y pedir el OTP.
  const handleRequestOtp = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setDecisionError(null);

      const { password, confirmPassword, birthDate } = registration;

      if (!isValidPassword(password)) {
        setDecisionError(PASSWORD_ERROR_MESSAGE);
        return;
      }
      if (password !== confirmPassword) {
        setDecisionError("Las contraseñas no coinciden.");
        return;
      }
      if (!birthDate) {
        setDecisionError("Ingresa tu fecha de nacimiento.");
        return;
      }

      const birth = new Date(birthDate);
      const now = new Date();
      let age = now.getFullYear() - birth.getFullYear();
      const monthDiff = now.getMonth() - birth.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
        age -= 1;
      }
      if (Number.isNaN(birth.getTime()) || age < 18) {
        setDecisionError("Debes ser mayor de edad para crear una cuenta.");
        return;
      }

      if (
        !formData.name.trim() ||
        !formData.email.trim() ||
        !formData.phone.trim() ||
        !formData.document.trim()
      ) {
        setDecisionError("Completa tus datos personales antes de crear la cuenta.");
        return;
      }

      setIsSendingOtp(true);
      try {
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "send-otp",
            registration: {
              name: formData.name.trim(),
              email: formData.email.trim(),
              phone: formData.phone.trim(),
              document: formData.document.trim(),
              password,
              birthDate,
            },
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setDecisionError(data.error || "No pudimos enviar el código.");
          return;
        }

        setOtpToken(data.otpToken);
        setDevOtp(data.devCode ?? null);
        setOtpCode("");
        setDecisionStep("otp");
      } catch {
        setDecisionError("Error de conexión. Intenta de nuevo.");
      } finally {
        setIsSendingOtp(false);
      }
    },
    [registration, formData]
  );

  // Paso 2 del registro: validar OTP y crear la orden con la cuenta.
  const handleOtpConfirm = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setDecisionError(null);

      if (!/^\d{6}$/.test(otpCode.trim())) {
        setDecisionError("Ingresa el código de 6 dígitos.");
        return;
      }

      await finalizeOrder("register", {
        registration: {
          password: registration.password,
          birthDate: registration.birthDate,
        },
        otp: { token: otpToken, code: otpCode.trim() },
      });
    },
    [otpCode, otpToken, registration.password, registration.birthDate, finalizeOrder]
  );

  // Confirmar Pedido: valida y abre el modal de decisión (no compra aún).
  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();

      // Bloqueo de seguridad UX: el staff no compra.
      if (isStaff) {
        setValidationError(STAFF_BLOCK_MESSAGE);
        return;
      }

      if (accessModel !== "RESERVATION" && totalItems === 0) {
        setValidationError("Selecciona al menos una entrada o producto para continuar.");
        return;
      }

      if (paymentType === "CUSTOM" && customAmountError) {
        setValidationError(customAmountError);
        return;
      }

      if (
        !formData.name.trim() ||
        !formData.email.trim() ||
        !formData.phone.trim() ||
        !formData.document.trim()
      ) {
        setValidationError("Por favor, completa todos tus datos personales.");
        return;
      }

      // Si compra 2 o más entradas en total, validar que cada acompañante tenga su nombre
      if (totalZoneTickets > 1) {
        let isFirstGlobalValidation = true;
        for (const [id, qty] of Object.entries(selectedZones)) {
          if (qty > 0) {
            const zoneObj = zones.find((z) => z.id === id);
            const zoneName = zoneObj?.name || "Zona";
            for (let i = 0; i < qty; i++) {
              if (isFirstGlobalValidation) {
                // La primera entrada global es del titular/comprador (ya validado en formData.name)
                isFirstGlobalValidation = false;
                continue;
              }
              const raw = attendeeNames[id]?.[i]?.trim();
              if (!raw) {
                setValidationError(
                  `Por favor indica el nombre del acompañante para la Entrada ${i + 1} (${zoneName}).`
                );
                return;
              }
            }
          }
        }
      }

      setErrorApi(null);
      setValidationError(null);
      setDecisionError(null);

      // Usuario ya autenticado como CONSUMER: no mostramos la pantalla
      // "¿Cómo quieres gestionar tus tickets?"; se crea la orden con su cuenta.
      if (session?.user && sessionRole === "CONSUMER") {
        setDecisionStep(null);
        void finalizeOrder("existing");
        return;
      }

      setDecisionStep("options");
    },
    [
      totalItems,
      totalZoneTickets,
      formData,
      selectedZones,
      attendeeNames,
      zones,
      accessModel,
      isStaff,
      session,
      sessionRole,
      paymentType,
      customAmountError,
      finalizeOrder,
    ]
  );

  // Ítems visibles del pedido: alimentan el mensaje premium de WhatsApp
  // (detalle con viñetas) tanto en "Pagar" como en "Reservar Consumo".
  const checkoutMessageItems = useMemo(() => {
    const items: Array<{ quantity: number; name: string }> = [];

    Object.entries(selectedZones).forEach(([id, qty]) => {
      if (qty <= 0) return;
      const zone = zones.find((z) => z.id === id);
      items.push({ quantity: qty, name: zone?.name ?? "Entrada" });
    });

    Object.entries(selectedProducts).forEach(([id, qty]) => {
      if (qty <= 0) return;
      const product = products.find((p) => p.id === id);
      items.push({ quantity: qty, name: product?.name ?? "Producto" });
    });

    return items;
  }, [selectedZones, selectedProducts, zones, products]);

  const handleWhatsAppClick = useCallback(() => {
    // La orden recién se creó en este modal: este comprobante siempre
    // corresponde al primer pago (total, 50% o monto personalizado).
    const mensaje = buildCustomerOrderMessage({
      orderCode: orderCode || "",
      total,
      amountPaid: amountDue,
      items: checkoutMessageItems,
    });
    window.open(
      `https://wa.me/${whatsappNumber || PUBLIC_WHATSAPP}?text=${encodeURIComponent(mensaje)}`,
      "_blank"
    );
  }, [orderCode, total, amountDue, whatsappNumber, checkoutMessageItems]);

  const isReservationOrder = accessModel === "RESERVATION" || paymentType === "EVENT";
  const accountingValidationRequired = requireAccountingValidation !== false;

  // Mensaje de confirmación de reserva con los datos reales de la orden.
  const reservationWhatsAppLink = useMemo(() => {
    const mensaje = buildCustomerOrderMessage({
      orderCode: orderCode || "",
      total,
      items: checkoutMessageItems,
    });

    return `https://wa.me/${
      whatsappNumber || PUBLIC_WHATSAPP
    }?text=${encodeURIComponent(mensaje)}`;
  }, [checkoutMessageItems, orderCode, total, whatsappNumber]);

  // ============================================================
  // TEXTOS DINÁMICOS SEGÚN ACCESS MODEL
  // ============================================================
  const defaultTrigger = useMemo(() => {
    if (accessModel === "FREE_ENTRY") return "Reservar Consumo";
    if (accessModel === "RESERVATION") return "Reservar Cupo";
    return "Comprar Entradas";
  }, [accessModel]);

  const submitButtonText = useMemo(() => {
    if (isSubmitting) return "Procesando...";
    if (accessModel === "RESERVATION") return "Confirmar Reserva";
    if (accessModel === "FREE_ENTRY") return "Confirmar Pedido";
    return "Confirmar Pedido";
  }, [accessModel, isSubmitting]);

  const headerTitle = useMemo(() => {
    if (accessModel === "FREE_ENTRY") return "Selecciona tu Consumo";
    if (accessModel === "RESERVATION") return "Reserva tu Cupo";
    return "Selecciona tus Entradas";
  }, [accessModel]);

  // ============================================================
  // RENDER
  // ============================================================
  const passwordIsValid = isValidPassword(registration.password);
  const passwordsMatch =
    registration.confirmPassword.length > 0 &&
    registration.password === registration.confirmPassword;

  const modalContent = isOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6"
    >
      <div
        className="checkout-backdrop-enter fixed inset-0 bg-[#0A1F2E]/80 backdrop-blur-sm"
        onClick={() => !isSubmitting && setIsOpen(false)}
      />

      <div className="checkout-enter relative bg-white w-full max-w-3xl h-[92dvh] sm:h-auto sm:max-h-[90vh] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden z-10">
        {isSuccess ? (
          <div className="p-6 sm:p-10 flex flex-col items-center justify-center text-center flex-grow overflow-y-auto">
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-[#0F4C81]/10 rounded-full flex items-center justify-center mb-5 animate-bounce">
              <CheckCircle2 className="w-10 h-10 sm:w-12 sm:h-12 text-[#0F4C81]" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-black text-[#0F4C81] uppercase tracking-wide mb-2 sm:mb-4">
              {accessModel === "RESERVATION"
                ? "¡Reserva Confirmada!"
                : paymentType === "EVENT"
                ? "¡Reserva Confirmada! Pagas en el Evento"
                : paymentType === "FULL"
                ? "¡Pedido Generado!"
                : paymentType === "HALF"
                ? "¡Reserva 50% Registrada!"
                : "¡Pago Personalizado Registrado!"}
            </h2>
            <div className="bg-[#F4F6F8] border border-gray-200 px-5 py-3 rounded-xl mb-4 w-full max-w-xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">
                Tu código de orden
              </p>
              <p className="text-2xl font-mono font-bold text-[#0F4C81] select-all">{orderCode}</p>
            </div>
            <p className="text-gray-600 text-sm mb-4 max-w-md">
              {accessModel === "RESERVATION" ? (
                <>Tu reserva está registrada. Te esperamos. Presenta este código al llegar.</>
              ) : paymentType === "EVENT" ? (
                <>
                  Gracias, <strong>{formData.name}</strong>. Reservamos tu lugar.
                  Debes pagar <strong>{formatPrice(total)}</strong> al ingresar al
                  evento. El personal verificará el pago antes de entregar tus
                  consumos.
                </>
              ) : paymentType !== "FULL" ? (
                <>
                  Gracias, <strong>{formData.name}</strong>. Registramos tu pago de{" "}
                  <strong>{formatPrice(amountDue)}</strong>. Debes pagar{" "}
                  <strong>{formatPrice(pendingBalance)}</strong> en la puerta del
                  evento. Al validarse tu pago recibirás tus códigos QR por correo y
                  WhatsApp.
                </>
              ) : accountingValidationRequired ? (
                <>Gracias por tu pedido, <strong>{formData.name}</strong>. Para completar tu compra y emitir tus tickets con QR, envía tu comprobante por WhatsApp.</>
              ) : (
                <>Gracias por tu pedido, <strong>{formData.name}</strong>. Tu pedido quedó registrado. Confirmaremos el pago y te enviaremos los tickets con QR por correo y WhatsApp.</>
              )}
            </p>

            {accessModel !== "RESERVATION" && paymentType !== "EVENT" && (
              <div className="w-full max-w-md mb-5 rounded-xl border border-[#0F4C81]/20 bg-[#0F4C81]/5 px-4 py-3 text-left">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#0F4C81] mb-1">
                  Envío de tickets
                </p>
                <p className="text-[13px] text-gray-600 font-medium leading-relaxed">
                  Los códigos QR se envían al correo y WhatsApp.
                </p>
              </div>
            )}

            {paymentType === "EVENT" && (
              <div className="w-full max-w-md mb-5 rounded-xl border border-[#C5A059]/40 bg-[#C5A059]/10 px-4 py-3 text-left">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#A9822F] mb-1">
                  Pago en puerta
                </p>
                <p className="text-[13px] font-medium leading-relaxed text-[#0A1F2E]">
                  Presenta tu código de orden al ingresar. El monto total es{" "}
                  <strong>{formatPrice(total)}</strong>.
                </p>
              </div>
            )}

            {isReservationOrder && (
              <a
                href={reservationWhatsAppLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 flex min-h-[48px] w-full max-w-md items-center justify-center gap-2 rounded-xl border-2 border-[#25D366] bg-white px-6 py-3.5 text-xs font-black uppercase tracking-wider text-[#128C4A] shadow-sm transition-all hover:bg-[#25D366] hover:text-white active:scale-[0.99]"
              >
                <WhatsAppIcon className="h-5 w-5" />
                Confirmar mi reserva por WhatsApp
              </a>
            )}

            <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md">
              {accessModel !== "RESERVATION" &&
                paymentType !== "EVENT" &&
                accountingValidationRequired && (
                  <button
                    type="button"
                    onClick={handleWhatsAppClick}
                    className="w-full bg-[#25D366] hover:bg-[#1ebe5d] active:scale-98 text-white px-6 py-4 rounded-xl text-sm font-black uppercase transition-all flex items-center justify-center gap-2 shadow-lg min-h-[48px]"
                  >
                    <WhatsAppIcon className="w-5 h-5" />
                    Enviar Comprobante
                  </button>
                )}
              {(accessModel === "RESERVATION" || paymentType === "EVENT") &&
                orderUrl && (
                  <a
                    href={orderUrl}
                    className="w-full bg-[#0F4C81] hover:bg-[#0B3A63] text-white px-6 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg min-h-[48px]"
                  >
                    <Ticket className="w-4 h-4" />
                    Ver mi reserva
                  </a>
                )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 px-6 py-3.5 rounded-xl text-xs font-bold uppercase transition-all min-h-[44px]"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* HEADER */}
            <div className="bg-[#F4F6F8] px-5 sm:px-6 py-4 sm:py-5 border-b border-gray-200 flex items-center justify-between shrink-0">
              <div>
                <p className="text-[10px] font-bold text-[#C5A059] uppercase tracking-[0.3em] mb-0.5">
                  GHL Titicaca
                </p>
                <h2 className="text-xl sm:text-2xl font-display font-black text-[#0F4C81] uppercase tracking-wide leading-tight">
                  {headerTitle}
                </h2>
                {eventTitle && (
                  <p className="text-xs text-gray-500 mt-1 truncate max-w-xs">{eventTitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar modal"
                className="w-10 h-10 rounded-full border border-gray-200 bg-white flex items-center justify-center text-gray-500 hover:bg-gray-100 active:scale-95 transition-all shadow-sm shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* CONTENIDO */}
            <div className="p-4 sm:p-6 md:p-8 overflow-y-auto overflow-x-hidden flex-grow bg-white overscroll-contain">
              {errorApi && (
                <div className="mb-5 bg-red-50 border-2 border-red-300 text-red-700 p-4 rounded-xl flex items-start gap-3">
                  <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider">Aviso</p>
                    <p className="text-sm font-medium mt-0.5">{errorApi}</p>
                  </div>
                </div>
              )}

              {validationError && (
                <div className="mb-5 bg-amber-50 border border-amber-300 text-amber-800 p-3.5 rounded-xl flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0 text-amber-600" />
                  <p className="text-xs sm:text-sm font-bold">{validationError}</p>
                </div>
              )}

              {isStaff && (
                <div className="mb-5 bg-red-50 border-2 border-red-300 text-red-700 p-4 rounded-xl flex items-start gap-3">
                  <Lock className="w-6 h-6 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider">
                      Compra restringida
                    </p>
                    <p className="text-sm font-medium mt-0.5">{STAFF_BLOCK_MESSAGE}</p>
                  </div>
                </div>
              )}

              <form id="checkout-form" onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
                
                {/* CÓDIGO DE COLABORADOR (solo si el evento lo activó) */}
                {collaboratorCodesEnabled && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#C5A059]" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-[#0F4C81]">
                      ¿Tienes un código de colaborador?
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-gray-600">
                    Ingrésalo para desbloquear zonas y precios exclusivos.
                  </p>

                  {isCollaborator ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                      <span className="text-xs font-bold text-emerald-700">
                        ¡Código aplicado! Estás viendo precios de colaborador.
                      </span>
                      <button
                        type="button"
                        onClick={removeCollaboratorCode}
                        className="text-[11px] font-black uppercase tracking-wider text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                      >
                        Quitar código
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={collaboratorCodeInput}
                          onChange={(e) => {
                            setCollaboratorCodeInput(e.target.value);
                            setCollaboratorCodeError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void applyCollaboratorCode();
                            }
                          }}
                          placeholder="Ej: COLABORADOR"
                          aria-label="Código de colaborador"
                          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2.5 font-mono text-sm uppercase text-gray-900 outline-none focus:border-[#0F4C81]"
                        />
                        <button
                          type="button"
                          onClick={() => void applyCollaboratorCode()}
                          disabled={isApplyingCode}
                          className="shrink-0 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#C5A059] disabled:opacity-50"
                        >
                          {isApplyingCode ? "Validando..." : "Aplicar"}
                        </button>
                      </div>
                      {collaboratorCodeError && (
                        <p className="mt-2 text-xs font-semibold text-red-600">
                          {collaboratorCodeError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                )}

                {/* CÓDIGO DE DESCUENTO (solo si el evento lo activó) */}
                {discountCodesEnabled && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
                  <div className="flex items-center gap-2">
                    <Percent className="h-4 w-4 text-[#0F4C81]" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-[#0F4C81]">
                      ¿Tienes un código de descuento?
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-gray-600">
                    Ingrésalo para aplicar el descuento al total de tu compra.
                  </p>

                  {appliedDiscount ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                      <span className="text-xs font-bold text-emerald-700">
                        Descuento aplicado
                        {appliedDiscount.type === "PERCENTAGE"
                          ? `: ${appliedDiscount.value}%`
                          : `: S/ ${appliedDiscount.value.toFixed(2)}`}
                        {discountAmount > 0
                          ? ` (-${formatPrice(discountAmount)})`
                          : ""}
                      </span>
                      <button
                        type="button"
                        onClick={removeDiscountCode}
                        className="text-[11px] font-black uppercase tracking-wider text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                      >
                        Quitar código
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={discountCodeInput}
                          onChange={(e) => {
                            setDiscountCodeInput(e.target.value);
                            setDiscountCodeError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void applyDiscountCode();
                            }
                          }}
                          placeholder="Ej: PROMO10"
                          aria-label="Código de descuento"
                          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2.5 font-mono text-sm uppercase text-gray-900 outline-none focus:border-[#0F4C81]"
                        />
                        <button
                          type="button"
                          onClick={() => void applyDiscountCode()}
                          disabled={isApplyingDiscount}
                          className="shrink-0 rounded-lg bg-[#0F4C81] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#C5A059] disabled:opacity-50"
                        >
                          {isApplyingDiscount ? "Validando..." : "Aplicar"}
                        </button>
                      </div>
                      {discountCodeError && (
                        <p className="mt-2 text-xs font-semibold text-red-600">
                          {discountCodeError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                )}

                {/* SECCIÓN ZONAS (solo si TICKETED o RESERVATION) */}
                {accessModel !== "FREE_ENTRY" && visibleZones.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3.5">
                      <Ticket className="w-5 h-5 text-[#0F4C81]" />
                      <h3 className="text-xs sm:text-sm font-bold text-[#0F4C81] uppercase tracking-widest">
                        {accessModel === "RESERVATION" ? "Selecciona tu horario/ticket" : "1. Selecciona tus Zonas"}
                      </h3>
                    </div>

                    <div className="space-y-3">
                      {visibleZones.map((zone) => {
                        const available = Math.max(zone.capacity - zone.soldCount, 0);
                        const isSoldOut = available === 0;
                        const qty = selectedZones[zone.id] || 0;
                        const collaboratorPriceActive =
                          isCollaborator &&
                          zone.collaboratorPrice !== null &&
                          zone.collaboratorPrice !== undefined;
                        const hasMultiplePrices =
                          !collaboratorPriceActive &&
                          zone.prices &&
                          Object.keys(zone.prices).length > 0;
                        const presaleActive =
                          !collaboratorPriceActive && isPresaleActive(zone);
                        const activePrice = getActivePrice(zone, isCollaborator);
                        const hasIncludedItems = zone.includedItems && zone.includedItems.length > 0;
                        const includedOpen = openIncludedItems[zone.id] || false;

                        return (
                          <div
                            key={zone.id}
                            className={`flex flex-col p-4 border rounded-xl transition-all ${
                              isSoldOut
                                ? "bg-gray-50 border-gray-200 opacity-60"
                                : qty > 0
                                ? "bg-blue-50/40 border-[#0F4C81] shadow-sm"
                                : "bg-white border-gray-300 shadow-sm"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <h4 className="font-display font-black text-lg text-[#0F4C81] uppercase truncate">
                                  {zone.name}
                                </h4>
                                
                                {/* Precio (colaborador o preventa si aplica) */}
                                {!hasMultiplePrices && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {collaboratorPriceActive ? (
                                      <>
                                        <p className="text-sm font-bold text-[#0F4C81]">
                                          {activePrice === 0
                                            ? "GRATIS"
                                            : formatPrice(activePrice)}
                                        </p>
                                        <p className="text-xs text-gray-400 line-through">
                                          {formatPrice(zone.price)}
                                        </p>
                                        <span className="rounded bg-[#0F4C81] px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                          Colaborador
                                        </span>
                                      </>
                                    ) : presaleActive && zone.presalePrice ? (
                                      <>
                                        <p className="text-sm font-bold text-[#C5A059]">
                                          {formatPrice(zone.presalePrice)}
                                        </p>
                                        <p className="text-xs text-gray-400 line-through">
                                          {formatPrice(zone.price)}
                                        </p>
                                        <span className="text-[9px] font-black text-white bg-[#C5A059] px-1.5 py-0.5 rounded uppercase">
                                          Preventa
                                        </span>
                                      </>
                                    ) : (
                                      <p className="text-sm font-bold text-[#C5A059]">
                                        {zone.price === 0 ? "GRATIS" : formatPrice(zone.price)}
                                      </p>
                                    )}
                                  </div>
                                )}
                                
                                <p className="text-[11px] text-gray-500 font-medium">
                                  {isSoldOut
                                    ? "Agotado"
                                    : available < 15
                                    ? `¡Solo quedan ${available}!`
                                    : `${available} disponibles`}
                                </p>
                              </div>

                              {!isSoldOut && (
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity("zone", zone.id, -1)}
                                    disabled={qty === 0}
                                    aria-label={`Disminuir ${zone.name}`}
                                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-300 bg-white flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-90 transition-all disabled:opacity-40 disabled:pointer-events-none shadow-sm"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <span className="font-bold text-[#0F4C81] w-7 text-center text-base">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity("zone", zone.id, 1)}
                                    disabled={qty >= available}
                                    aria-label={`Aumentar ${zone.name}`}
                                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-gray-300 bg-[#0F4C81] text-white flex items-center justify-center hover:bg-[#C5A059] active:scale-90 transition-all disabled:opacity-40 disabled:pointer-events-none shadow-sm"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Tiers de precio */}
                            {hasMultiplePrices && !isSoldOut && (
                              <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-2">
                                {Object.entries(zone.prices!).map(([type, price]) => {
                                  const isSelected =
                                    selectedPriceTier[zone.id] === type ||
                                    (!selectedPriceTier[zone.id] &&
                                      Object.keys(zone.prices!)[0] === type);

                                  return (
                                    <button
                                      key={type}
                                      type="button"
                                      onClick={() =>
                                        setSelectedPriceTier((prev) => ({ ...prev, [zone.id]: type }))
                                      }
                                      className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-1.5 active:scale-95 ${
                                        isSelected
                                          ? "bg-[#0F4C81] text-white shadow-sm"
                                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                                      }`}
                                    >
                                      <span>{type}:</span>
                                      <span className="font-mono">{formatPrice(price)}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* ACORDEÓN "QUÉ INCLUYE" */}
                            {hasIncludedItems && (
                              <div className="mt-3 pt-3 border-t border-gray-100">
                                <button
                                  type="button"
                                  onClick={() => toggleIncludedItems(zone.id)}
                                  className="w-full flex items-center justify-between text-left group"
                                >
                                  <span className="text-xs font-black text-[#0F4C81] uppercase tracking-wider flex items-center gap-1.5">
                                    <Info className="w-3.5 h-3.5 text-[#C5A059]" />
                                    ¿Qué incluye esta entrada?
                                  </span>
                                  {includedOpen ? (
                                    <ChevronUp className="w-4 h-4 text-[#0F4C81]" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4 text-[#0F4C81]" />
                                  )}
                                </button>
                                {includedOpen && (
                                  <div className="mt-3 space-y-2 pl-5 border-l-2 border-[#C5A059]/50">
                                    {zone.includedItems!.map((item, i) => (
                                      <div key={i} className="flex flex-col">
                                        <p className="text-xs font-bold text-[#0A1F2E] uppercase tracking-wide">
                                          {item.name}
                                        </p>
                                        <p className="text-[11px] text-gray-500 leading-relaxed">
                                          {item.description}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SECCIÓN PRODUCTOS (siempre visible si hay productos) */}
                {products.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-3.5">
                      <ShoppingBag className="w-5 h-5 text-[#0F4C81]" />
                      <h3 className="text-xs sm:text-sm font-bold text-[#0F4C81] uppercase tracking-widest">
                        {accessModel === "FREE_ENTRY" ? "Selecciona tu Consumo" : accessModel === "RESERVATION" ? "2. Añade extras (Opcional)" : "2. Añade Extras (Opcional)"}
                      </h3>
                    </div>

                    <div className="space-y-5">
                      {Object.entries(groupedProducts).map(([category, items]) => (
                        <div key={category}>
                          <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 pl-1">
                            {getCategoryLabel(category)}
                          </h4>
                          <div className="space-y-2">
                            {items.map((product) => {
                              const qty = selectedProducts[product.id] || 0;
                              const description = product.description?.trim();
                              const hasDescription = Boolean(description);
                              const descriptionOpen =
                                openProductDescriptions[product.id] ?? false;

                              return (
                                <div
                                  key={product.id}
                                  className="flex flex-col gap-3 rounded-xl border border-gray-300 bg-white p-3.5 shadow-sm transition-colors hover:border-gray-400 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                                >
                                  <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#0F4C81]/10 bg-[#0F4C81]/5 sm:h-11 sm:w-11">
                                      {getCategoryIcon(category)}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      {hasDescription ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOpenProductDescriptions((prev) => ({
                                              ...prev,
                                              [product.id]: !prev[product.id],
                                            }))
                                          }
                                          aria-expanded={descriptionOpen}
                                          aria-controls={`product-desc-${product.id}`}
                                          className="flex w-full items-start justify-between gap-2 text-left"
                                        >
                                          <h5
                                            title={product.name}
                                            className="line-clamp-2 break-words text-sm font-semibold leading-snug text-gray-900 sm:text-base"
                                          >
                                            {product.name}
                                          </h5>
                                          <ChevronDown
                                            className={`mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 ${
                                              descriptionOpen ? "rotate-180" : ""
                                            }`}
                                          />
                                        </button>
                                      ) : (
                                        <h5
                                          title={product.name}
                                          className="line-clamp-2 break-words text-sm font-semibold leading-snug text-gray-900 sm:text-base"
                                        >
                                          {product.name}
                                        </h5>
                                      )}

                                      <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                                        <p className="text-sm font-bold text-[#C5A059]">
                                          {formatPrice(
                                            getProductPrice(product, isCollaborator)
                                          )}
                                        </p>
                                        {isCollaborator &&
                                          product.collaboratorPrice !== null &&
                                          product.collaboratorPrice !==
                                            undefined && (
                                            <>
                                              <p className="text-[11px] text-gray-400 line-through">
                                                {formatPrice(product.price)}
                                              </p>
                                              <span className="rounded bg-[#0F4C81] px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                                Colaborador
                                              </span>
                                            </>
                                          )}
                                        <span className="text-[11px] font-semibold text-gray-500">
                                          {product.stock >= 9999
                                            ? "Stock disponible"
                                            : product.stock > 0
                                            ? `${product.stock} disponibles`
                                            : "Agotado"}
                                        </span>
                                      </div>

                                      {hasDescription && descriptionOpen && (
                                        <p
                                          id={`product-desc-${product.id}`}
                                          className="mt-2 rounded-lg bg-[#F4F6F8] px-2.5 py-2 text-[12px] leading-relaxed text-gray-600"
                                        >
                                          {description}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 sm:justify-end sm:border-0 sm:pt-0">
                                    <span className="text-[11px] font-semibold text-gray-500 sm:hidden">
                                      {qty > 0 ? "Cantidad" : "Agregar"}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => updateQuantity("product", product.id, -1)}
                                        disabled={qty === 0}
                                        aria-label={`Quitar una unidad de ${product.name}`}
                                        className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-300 bg-white text-gray-700 shadow-sm transition-all hover:bg-gray-100 active:scale-90 disabled:pointer-events-none disabled:opacity-40"
                                      >
                                        <Minus className="w-4 h-4" />
                                      </button>
                                      <span className="w-6 text-center text-sm font-bold text-[#0F4C81]">
                                        {qty}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => updateQuantity("product", product.id, 1)}
                                        disabled={qty >= product.stock}
                                        aria-label={`Agregar una unidad de ${product.name}`}
                                        className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-300 bg-[#0F4C81] text-white shadow-sm transition-all hover:bg-[#C5A059] active:scale-90 disabled:pointer-events-none disabled:opacity-40"
                                      >
                                        <Plus className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* FORMA DE PAGO: solo opciones habilitadas en el evento */}
                {!isStaff && accessModel !== "RESERVATION" && paymentOptionCount > 0 && (
                  <div className="bg-[#F4F6F8] p-4 sm:p-6 rounded-2xl border border-gray-200">
                    <div className="flex items-center gap-2 mb-1">
                      <Wallet className="w-5 h-5 text-[#0F4C81]" />
                      <h3 className="text-xs sm:text-sm font-bold text-[#0F4C81] uppercase tracking-widest">
                        Forma de Pago
                      </h3>
                    </div>
                    <p className="text-[11px] text-gray-500 mb-3.5">
                      Elige cómo deseas pagar tu pedido.
                    </p>

                    <div
                      role="radiogroup"
                      aria-label="Forma de pago"
                      className={`grid grid-cols-1 gap-3 ${
                        paymentOptionCount >= 3
                          ? "sm:grid-cols-2"
                          : paymentOptionCount === 2
                          ? "sm:grid-cols-2"
                          : "sm:grid-cols-1"
                      }`}
                    >
                      {fullPaymentEnabled && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentType === "FULL"}
                        onClick={() => setPaymentType("FULL")}
                        className={`text-left p-4 rounded-xl border-2 transition-all active:scale-[0.99] ${
                          paymentType === "FULL"
                            ? "border-[#0F4C81] bg-white shadow-sm"
                            : "border-gray-200 bg-white/60 hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-[#0F4C81] uppercase tracking-wide">
                            Pago Total (100%)
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              paymentType === "FULL"
                                ? "border-[#0F4C81]"
                                : "border-gray-300"
                            }`}
                          >
                            {paymentType === "FULL" && (
                              <span className="w-2 h-2 rounded-full bg-[#0F4C81]" />
                            )}
                          </span>
                        </div>
                        <p
                          className={`mt-1.5 text-lg font-display font-black ${
                            paymentType === "FULL" ? "text-[#C5A059]" : "text-gray-400"
                          }`}
                        >
                          {formatPrice(total)}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Paga todo ahora y recibe tus QRs al confirmar.
                        </p>
                      </button>
                      )}

                      {splitPaymentEnabled && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentType === "HALF"}
                        onClick={() => setPaymentType("HALF")}
                        className={`text-left p-4 rounded-xl border-2 transition-all active:scale-[0.99] ${
                          paymentType === "HALF"
                            ? "border-[#C5A059] bg-white shadow-sm"
                            : "border-gray-200 bg-white/60 hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-[#0F4C81] uppercase tracking-wide">
                            Adelanto (50%)
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              paymentType === "HALF"
                                ? "border-[#C5A059]"
                                : "border-gray-300"
                            }`}
                          >
                            {paymentType === "HALF" && (
                              <span className="w-2 h-2 rounded-full bg-[#C5A059]" />
                            )}
                          </span>
                        </div>
                        <p
                          className={`mt-1.5 text-lg font-display font-black ${
                            paymentType === "HALF" ? "text-[#C5A059]" : "text-gray-400"
                          }`}
                        >
                          {formatPrice(Math.round((total / 2) * 100) / 100)}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Pagas ahora la mitad. Saldo pendiente en puerta.
                        </p>
                      </button>
                      )}

                      {customPaymentEnabled && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentType === "CUSTOM"}
                        onClick={() => setPaymentType("CUSTOM")}
                        className={`text-left p-4 rounded-xl border-2 transition-all active:scale-[0.99] ${
                          paymentType === "CUSTOM"
                            ? "border-amber-500 bg-white shadow-sm"
                            : "border-gray-200 bg-white/60 hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-[#0F4C81] uppercase tracking-wide">
                            Pago Personalizado
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              paymentType === "CUSTOM"
                                ? "border-amber-500"
                                : "border-gray-300"
                            }`}
                          >
                            {paymentType === "CUSTOM" && (
                              <span className="w-2 h-2 rounded-full bg-amber-500" />
                            )}
                          </span>
                        </div>
                        <p
                          className={`mt-1.5 text-lg font-display font-black ${
                            paymentType === "CUSTOM" ? "text-amber-600" : "text-gray-400"
                          }`}
                        >
                          Desde {formatPrice(minimumCustomPayment)}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Elige el monto exacto. Mínimo {minCustomPercent}% del total.
                        </p>
                      </button>
                      )}

                      {payAtEventEnabled && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentType === "EVENT"}
                        onClick={() => setPaymentType("EVENT")}
                        className={`text-left p-4 rounded-xl border-2 transition-all active:scale-[0.99] ${
                          paymentType === "EVENT"
                            ? "border-[#C5A059] bg-white shadow-sm"
                            : "border-gray-200 bg-white/60 hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-[#0F4C81] uppercase tracking-wide">
                            Reservar y Pagar en el Evento
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              paymentType === "EVENT"
                                ? "border-[#C5A059]"
                                : "border-gray-300"
                            }`}
                          >
                            {paymentType === "EVENT" && (
                              <span className="w-2 h-2 rounded-full bg-[#C5A059]" />
                            )}
                          </span>
                        </div>
                        <p
                          className={`mt-1.5 text-lg font-display font-black ${
                            paymentType === "EVENT" ? "text-[#C5A059]" : "text-gray-400"
                          }`}
                        >
                          S/ 0.00 ahora
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Reserva tu lugar y paga {formatPrice(total)} al ingresar
                          al evento.
                        </p>
                      </button>
                      )}
                    </div>

                    {paymentType === "CUSTOM" && (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                        <label
                          htmlFor="custom-payment-amount"
                          className="block text-[10px] font-bold uppercase tracking-widest text-gray-600"
                        >
                          Monto a pagar ahora (S/)
                        </label>
                        <input
                          id="custom-payment-amount"
                          type="number"
                          inputMode="decimal"
                          min={minimumCustomPayment}
                          max={total}
                          step="0.01"
                          value={customAmountInput}
                          onChange={(e) => {
                            setCustomAmountInput(e.target.value);
                            setValidationError(null);
                          }}
                          placeholder={minimumCustomPayment.toFixed(2)}
                          className="mt-1.5 w-full rounded-lg border border-amber-300 bg-white px-3 py-2.5 text-[15px] font-bold text-[#0A1F2E] outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                        />
                        <p className="mt-1.5 text-[10px] font-medium text-gray-500">
                          Mínimo permitido: {formatPrice(minimumCustomPayment)} ({minCustomPercent}% del total).
                        </p>
                        {customAmountError && customAmountInput.trim() !== "" && (
                          <div
                            role="alert"
                            className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {customAmountError}
                          </div>
                        )}
                      </div>
                    )}

                    {appliedDiscount && discountAmount > 0 && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs">
                        <span className="font-bold text-emerald-800">
                          Descuento aplicado
                        </span>
                        <span className="font-black text-emerald-700">
                          -{formatPrice(discountAmount)}
                        </span>
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-1 gap-1.5 rounded-xl border border-gray-200 bg-white p-3.5 text-xs sm:grid-cols-3">
                      <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                          Total
                        </span>
                        <span className="font-black text-[#0A1F2E]">
                          {formatPrice(total)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                          Pagando ahora
                        </span>
                        <span className="font-black text-[#0F4C81]">
                          {formatPrice(amountDue)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                          Saldo pendiente
                        </span>
                        <span
                          className={`font-black ${
                            pendingBalance > 0.009
                              ? "text-amber-600"
                              : "text-emerald-600"
                          }`}
                        >
                          {formatPrice(pendingBalance)}
                        </span>
                      </div>
                    </div>

                    <p className="mt-3 text-[11px] text-gray-500 leading-relaxed">
                      Los QRs se emiten al crear la orden y se envían al correo y
                      WhatsApp cuando el pago quede confirmado, incluso si es parcial.
                      El saldo pendiente se cobra en puerta.
                    </p>
                  </div>
                )}

                {/* MINI-LOGIN (arriba del formulario de datos) */}
                {!session?.user && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMiniLogin((v) => !v);
                        setLoginError(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F4C81] hover:text-[#C5A059] transition-colors"
                    >
                      <User className="w-3.5 h-3.5" />
                      ¿Ya tienes cuenta? Inicia sesión aquí
                    </button>

                    {miniLogin && (
                      <div className="bg-white border border-gray-300 rounded-xl p-3.5 shadow-sm">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="email"
                            autoComplete="email"
                            placeholder="Correo electrónico"
                            value={loginForm.email}
                            onChange={(e) =>
                              setLoginForm((prev) => ({ ...prev, email: e.target.value }))
                            }
                            className="w-full p-2.5 border border-gray-300 rounded-lg text-[15px] text-gray-900 outline-none focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                          />
                          <input
                            type="password"
                            autoComplete="current-password"
                            placeholder="Contraseña"
                            value={loginForm.password}
                            onChange={(e) =>
                              setLoginForm((prev) => ({ ...prev, password: e.target.value }))
                            }
                            className="w-full p-2.5 border border-gray-300 rounded-lg text-[15px] text-gray-900 outline-none focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                          />
                        </div>

                        {loginError && (
                          <p className="mt-2 text-[11px] font-bold text-red-600">{loginError}</p>
                        )}

                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleLogin(false)}
                            disabled={isLoggingIn}
                            className="inline-flex items-center gap-1.5 bg-[#0F4C81] hover:bg-[#0A1F2E] text-white px-3.5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors disabled:opacity-50"
                          >
                            {isLoggingIn ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <LogIn className="w-3.5 h-3.5" />
                            )}
                            Ingresar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMiniLogin(false);
                              setLoginError(null);
                            }}
                            className="text-[11px] font-bold text-gray-500 hover:text-gray-700"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* DATOS DEL COMPRADOR (oculto para staff) */}
                {!isStaff && (
                <div className="bg-[#F4F6F8] p-4 sm:p-6 rounded-2xl border border-gray-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#0F4C81]" />
                      <h3 className="text-xs sm:text-sm font-bold text-[#0F4C81] uppercase tracking-widest">
                        Tus Datos
                      </h3>
                    </div>

                    {session?.user && (
                      <span className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase tracking-wider">
                        <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                        Cuenta activa ({session.user.name?.split(" ")[0] || "Cliente"})
                      </span>
                    )}
                  </div>

                  {session?.user && (
                    <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-3 mb-4 text-xs text-[#0F4C81] flex items-start gap-2">
                      <Info className="w-4 h-4 text-[#0F4C81] shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        Datos cargados desde tu cuenta. Si tu nombre y DNI ya están
                        registrados quedan bloqueados para proteger tus entradas; puedes
                        ajustar el correo y el teléfono.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                        Nombre Completo *
                      </label>
                      <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleInputChange}
                        placeholder="Ej: Juan Pérez"
                        readOnly={Boolean(session?.user && formData.name)}
                        className={`w-full p-3.5 border rounded-xl text-[16px] outline-none transition-colors ${
                          session?.user && formData.name
                            ? "bg-gray-100 text-gray-700 border-gray-300 cursor-not-allowed select-none"
                            : "bg-white text-gray-900 border-gray-300 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                        }`}
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                        Correo Electrónico *
                      </label>
                      <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        placeholder="Ej: juan@email.com"
                        className="w-full p-3.5 border rounded-xl text-[16px] outline-none transition-colors bg-white text-gray-900 border-gray-300 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                        WhatsApp *
                      </label>
                      <input
                        type="tel"
                        name="phone"
                        value={formData.phone}
                        onChange={handleInputChange}
                        placeholder="Ej: 987 654 321"
                        className="w-full p-3.5 border rounded-xl text-[16px] outline-none transition-colors bg-white text-gray-900 border-gray-300 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                        DNI / Pasaporte *
                      </label>
                      <input
                        type="text"
                        name="document"
                        value={formData.document}
                        onChange={handleInputChange}
                        placeholder="Ej: 71234567"
                        readOnly={Boolean(session?.user && formData.document)}
                        className={`w-full p-3.5 border rounded-xl text-[16px] outline-none transition-colors ${
                          session?.user && formData.document
                            ? "bg-gray-100 text-gray-700 border-gray-300 cursor-not-allowed select-none"
                            : "bg-white text-gray-900 border-gray-300 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                        }`}
                        required
                      />
                    </div>
                  </div>
                </div>
                )}

                {/* NOMBRES DE ACOMPAÑANTES (Solo aparece si compra 2 o más entradas en total) */}
                {!isStaff && accessModel !== "FREE_ENTRY" && totalZoneTickets > 1 && (
                  <div className="bg-[#F4F6F8] p-4 sm:p-6 rounded-2xl border border-gray-200 space-y-4">
                    <div className="flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#0F4C81]" />
                      <div>
                        <h3 className="text-xs sm:text-sm font-bold text-[#0F4C81] uppercase tracking-widest">
                          Nombres de tus Acompañantes
                        </h3>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          La primera entrada está asignada automáticamente a ti ({formData.name || "Comprador"}). Ingresa el nombre de tus acompañantes para sus entradas con QR.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4 pt-1">
                      {visibleZones.map((zone) => {
                        const qty = selectedZones[zone.id] || 0;
                        if (qty === 0) return null;

                        const isFirstZoneWithTickets =
                          zones.find((z) => (selectedZones[z.id] || 0) > 0)?.id === zone.id;

                        return (
                          <div
                            key={zone.id}
                            className="bg-white p-4 rounded-xl border border-gray-300 shadow-sm space-y-3"
                          >
                            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                              <h4 className="font-bold text-xs uppercase tracking-wider text-[#0F4C81]">
                                {zone.name}
                              </h4>
                              <span className="text-[11px] font-bold text-[#C5A059] bg-[#C5A059]/10 px-2 py-0.5 rounded">
                                {qty} {qty === 1 ? "entrada" : "entradas"}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {Array.from({ length: qty }).map((_, idx) => {
                                const isFirstGlobalTicket = isFirstZoneWithTickets && idx === 0;

                                // La primera entrada es del titular (no editable, toma el nombre del formulario principal)
                                if (isFirstGlobalTicket) {
                                  return (
                                    <div key={idx} className="space-y-1">
                                      <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                                        Entrada 1 — Titular (Comprador)
                                      </label>
                                      <div className="w-full p-3 bg-gray-100 border border-gray-200 rounded-xl text-[15px] font-medium text-gray-700 select-none">
                                        {formData.name.trim() || "Nombre del Comprador (Titular)"}
                                      </div>
                                    </div>
                                  );
                                }

                                const currentVal = attendeeNames[zone.id]?.[idx] ?? "";

                                return (
                                  <div key={idx} className="space-y-1">
                                    <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                                      Entrada {idx + 1} — Acompañante *
                                    </label>
                                    <input
                                      type="text"
                                      value={currentVal}
                                      onChange={(e) =>
                                        handleAttendeeNameChange(zone.id, idx, e.target.value)
                                      }
                                      placeholder="Ej: Nombre y Apellido del acompañante"
                                      className="w-full p-3 bg-white border border-gray-300 rounded-xl text-[15px] text-gray-900 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81] outline-none"
                                      required
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            </div>

            {/* BARRA INFERIOR */}
            <div className="bg-[#0F4C81] p-4 sm:p-6 border-t border-white/10 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
                <div className="text-white flex sm:flex-col justify-between sm:justify-start items-baseline sm:items-start">
                  <p className="text-[11px] text-blue-200 uppercase tracking-widest">
                    {accessModel === "RESERVATION"
                      ? "A pagar en local"
                      : paymentType === "HALF"
                      ? "Pagas ahora (50%)"
                      : paymentType === "CUSTOM"
                      ? "Pagas ahora (personalizado)"
                      : "Total a pagar"}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl sm:text-3xl font-display font-black text-[#C5A059]">
                      {accessModel === "RESERVATION"
                        ? "Reserva"
                        : formatPrice(amountDue)}
                    </p>
                    {accessModel !== "RESERVATION" && (
                      <span className="text-xs text-blue-200">({totalItems} ítems)</span>
                    )}
                  </div>
                  {accessModel !== "RESERVATION" && paymentType !== "FULL" && (
                    <p className="text-[10px] sm:text-[11px] text-blue-100 leading-tight">
                      Saldo pendiente en puerta: {formatPrice(pendingBalance)}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  form="checkout-form"
                  disabled={
                    isStaff ||
                    isSubmitting ||
                    (accessModel !== "RESERVATION" && totalItems === 0) ||
                    (paymentType === "CUSTOM" && !!customAmountError)
                  }
                  className="w-full sm:w-auto bg-[#C5A059] hover:bg-white text-[#0F4C81] px-8 py-3.5 sm:py-4 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#C5A059] min-h-[48px] flex items-center justify-center active:scale-98"
                >
                  {isStaff ? "No disponible para personal" : submitButtonText}
                </button>
              </div>
            </div>
          </>
        )}

        {/* MODAL DE DECISIÓN (se muestra encima del checkout) */}
        {decisionStep && !isSuccess && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0A1F2E]/55 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-200 bg-[#F4F6F8] px-4 py-3">
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#C5A059]">
                  GHL Titicaca
                </p>
                <button
                  type="button"
                  onClick={() => !isSubmitting && setDecisionStep(null)}
                  aria-label="Cerrar"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition-all hover:bg-gray-100 active:scale-95"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="p-5">
                {decisionError && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-[11px] font-semibold text-red-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{decisionError}</span>
                  </div>
                )}

                {decisionStep === "options" && !session?.user && (
                  <>
                    <h3 className="text-sm font-black uppercase tracking-wide text-[#0F4C81]">
                      Para gestionar tus tickets, elige una opción:
                    </h3>

                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDecisionError(null);
                          if (session?.user) {
                            void finalizeOrder("existing");
                          } else {
                            setDecisionStep("login");
                          }
                        }}
                        disabled={isSubmitting}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-3 text-[11px] font-black uppercase tracking-wider text-white transition-colors hover:bg-[#0A1F2E] disabled:opacity-50"
                      >
                        <LogIn className="h-4 w-4" />
                        Ingresar a mi cuenta
                      </button>

                      {!session?.user && (
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionError(null);
                            setDecisionStep("register");
                          }}
                          disabled={isSubmitting}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#C5A059] bg-white px-4 py-3 text-[11px] font-black uppercase tracking-wider text-[#0F4C81] transition-colors hover:bg-[#C5A059]/10 disabled:opacity-50"
                        >
                          <UserPlus className="h-4 w-4" />
                          Registrarme
                        </button>
                      )}

                      <div className="pt-1 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setDecisionError(null);
                            void finalizeOrder("guest");
                          }}
                          disabled={isSubmitting}
                          className="text-[11px] font-bold text-gray-500 underline underline-offset-2 transition-colors hover:text-gray-700 disabled:opacity-50"
                        >
                          Continuar como invitado
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {decisionStep === "login" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleLogin(true);
                    }}
                    className="space-y-2.5"
                  >
                    <h3 className="text-sm font-black uppercase tracking-wide text-[#0F4C81]">
                      Ingresa a tu cuenta
                    </h3>

                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="Correo electrónico"
                      value={loginForm.email}
                      onChange={(e) =>
                        setLoginForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-300 p-3 text-[15px] text-gray-900 outline-none focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                      required
                    />
                    <input
                      type="password"
                      autoComplete="current-password"
                      placeholder="Contraseña"
                      value={loginForm.password}
                      onChange={(e) =>
                        setLoginForm((prev) => ({ ...prev, password: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-300 p-3 text-[15px] text-gray-900 outline-none focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                      required
                    />

                    {loginError && (
                      <p className="text-[11px] font-bold text-red-600">{loginError}</p>
                    )}

                    <button
                      type="submit"
                      disabled={isLoggingIn || isSubmitting}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-3 text-[11px] font-black uppercase tracking-wider text-white transition-colors hover:bg-[#0A1F2E] disabled:opacity-50"
                    >
                      {isLoggingIn ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <LogIn className="h-4 w-4" />
                      )}
                      Ingresar y pagar
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLoginError(null);
                        setDecisionStep("options");
                      }}
                      className="flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px] font-bold text-gray-500 hover:text-gray-700"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Volver
                    </button>
                  </form>
                )}

                {decisionStep === "register" && (
                  <form onSubmit={handleRequestOtp} className="space-y-2.5">
                    <h3 className="text-sm font-black uppercase tracking-wide text-[#0F4C81]">
                      Crear mi cuenta
                    </h3>
                    <p className="text-[11px] leading-relaxed text-gray-500">
                      Enviaremos un código de verificación a{" "}
                      <strong className="text-[#0F4C81]">{formData.email}</strong>.
                    </p>

                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-gray-400" />
                      <input
                        type="password"
                        autoComplete="new-password"
                        placeholder="Contraseña"
                        value={registration.password}
                        onChange={(e) =>
                          setRegistration((prev) => ({ ...prev, password: e.target.value }))
                        }
                        className={`w-full rounded-xl border py-3 pl-9 pr-3 text-[15px] text-gray-900 outline-none focus:ring-1 ${
                          registration.password.length === 0 || passwordIsValid
                            ? "border-gray-300 focus:border-[#0F4C81] focus:ring-[#0F4C81]"
                            : "border-red-300 focus:border-red-500 focus:ring-red-500"
                        }`}
                        minLength={8}
                        required
                      />
                    </div>

                    <p
                      className={`text-[10px] leading-relaxed ${
                        registration.password.length > 0 && !passwordIsValid
                          ? "font-semibold text-red-600"
                          : "text-gray-500"
                      }`}
                    >
                      {PASSWORD_ERROR_MESSAGE}
                    </p>

                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Repite la contraseña"
                      value={registration.confirmPassword}
                      onChange={(e) =>
                        setRegistration((prev) => ({
                          ...prev,
                          confirmPassword: e.target.value,
                        }))
                      }
                      className={`w-full rounded-xl border p-3 text-[15px] text-gray-900 outline-none focus:ring-1 ${
                        registration.confirmPassword.length === 0 || passwordsMatch
                          ? "border-gray-300 focus:border-[#0F4C81] focus:ring-[#0F4C81]"
                          : "border-red-300 focus:border-red-500 focus:ring-red-500"
                      }`}
                      minLength={8}
                      required
                    />

                    {registration.confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="text-[10px] font-semibold text-red-600">
                        Las contraseñas no coinciden.
                      </p>
                    )}

                    <label className="block text-[10px] font-black uppercase tracking-wider text-gray-500">
                      Fecha de nacimiento *
                    </label>
                    <input
                      type="date"
                      value={registration.birthDate}
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={(e) =>
                        setRegistration((prev) => ({ ...prev, birthDate: e.target.value }))
                      }
                      className="w-full rounded-xl border border-gray-300 p-3 text-[15px] text-gray-900 outline-none focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                      required
                    />
                    <p className="text-[10px] text-gray-500">
                      Debes ser mayor de edad para crear una cuenta.
                    </p>

                    <button
                      type="submit"
                      disabled={
                        isSendingOtp ||
                        !passwordIsValid ||
                        !passwordsMatch ||
                        !registration.birthDate
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-3 text-[11px] font-black uppercase tracking-wider text-white transition-colors hover:bg-[#0A1F2E] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSendingOtp ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserPlus className="h-4 w-4" />
                      )}
                      Crear cuenta
                    </button>

                    <button
                      type="button"
                      onClick={() => setDecisionStep("options")}
                      className="flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px] font-bold text-gray-500 hover:text-gray-700"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Volver
                    </button>
                  </form>
                )}

                {decisionStep === "otp" && (
                  <form onSubmit={handleOtpConfirm} className="space-y-2.5">
                    <h3 className="text-sm font-black uppercase tracking-wide text-[#0F4C81]">
                      Verifica tu correo
                    </h3>
                    <p className="text-[11px] leading-relaxed text-gray-500">
                      Escribe el código de 6 dígitos que enviamos a{" "}
                      <strong className="text-[#0F4C81]">{formData.email}</strong>.
                    </p>

                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="000000"
                      className="w-full rounded-xl border border-gray-300 p-3 text-center font-mono text-2xl tracking-[0.4em] text-[#0F4C81] outline-none focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                      required
                    />

                    {devOtp && (
                      <p className="text-center text-[10px] text-gray-500">
                        Modo desarrollo · código:{" "}
                        <strong className="font-mono text-[#0F4C81]">{devOtp}</strong>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-3 text-[11px] font-black uppercase tracking-wider text-white transition-colors hover:bg-[#0A1F2E] disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Verificar y pagar
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOtpCode("");
                        setDecisionStep("register");
                      }}
                      className="flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px] font-bold text-gray-500 hover:text-gray-700"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Volver
                    </button>
                  </form>
                )}

                {isSubmitting && decisionStep === "options" && (
                  <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#0F4C81]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Procesando tu pedido...
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-label={triggerAriaLabel}
        className={className || "w-full relative overflow-hidden group flex items-center justify-center gap-2"}
      >
        {children ?? (
          <span className="relative z-10 flex items-center gap-2">{triggerText || defaultTrigger}</span>
        )}
      </button>

      {mounted && isOpen && createPortal(modalContent, document.body)}
    </>
  );
}