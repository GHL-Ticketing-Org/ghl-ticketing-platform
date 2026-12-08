// ============================================================
// SEED UNIFICADO — GHL LAGO TITICACA
// ============================================================
// Este seed mantiene los datos del legado B2B (salones, catering,
// admin users, propuesta demo) y agrega los datos iniciales del
// ticketing premium (roles, SUPERADMIN, evento demo con zonas y productos).
// Es idempotente: se puede correr N veces sin duplicar.
// ============================================================

import { CategoriaCatering, PrismaClient, RoleName } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Iniciando seed unificado...\n");

  // ============================================================
  // PARTE 1 — LEGADO B2B (INTACTO)
  // ============================================================

  console.log("🏛️  [LEGADO B2B] Sembrando salones...");

  const salones = [
    {
      slug: "salon-imperial",
      nombre: "Salón Imperial",
      descripcion:
        "El salón más grandioso del hotel. Candelabros de cristal de Murano, mármol italiano y vista panorámica a la ciudad. Ideal para galas y bodas de alto perfil.",
      aforoCocktail: 500,
      aforoBanquete: 350,
      aforoEscuela: 300,
      aforoAuditorio: 450,
      dimensionesM2: 850,
      alturaTechoM: 7.5,
      equipamiento: [
        "Sistema de sonido Bose Professional",
        "Pantalla LED 6x3m",
        "Iluminación robótica inteligente",
        "Escenario modular 8x6m",
        "Cabina de traducción simultánea",
      ],
      imagenPrincipal: "/placeholders/salon-imperial.jpg",
      galeria: [
        "/placeholders/salon-imperial-1.jpg",
        "/placeholders/salon-imperial-2.jpg",
        "/placeholders/salon-imperial-3.jpg",
      ],
      tourUrl: null,
      precioBase: 15000,
    },
    {
      slug: "salon-real",
      nombre: "Salón Real",
      descripcion:
        "Elegancia clásica con acabados en oro y terciopelo. Perfecto para cenas de gala íntimas y celebraciones corporativas exclusivas.",
      aforoCocktail: 250,
      aforoBanquete: 180,
      aforoEscuela: 150,
      aforoAuditorio: 220,
      dimensionesM2: 420,
      alturaTechoM: 5.2,
      equipamiento: [
        "Sistema de sonido JBL",
        "Pantalla LED 4x2.5m",
        "Iluminación escénica DMX",
        "Escenario modular 6x4m",
      ],
      imagenPrincipal: "/placeholders/salon-real.jpg",
      galeria: [
        "/placeholders/salon-real-1.jpg",
        "/placeholders/salon-real-2.jpg",
      ],
      tourUrl: null,
      precioBase: 8500,
    },
    {
      slug: "salon-jade",
      nombre: "Salón Jade",
      descripcion:
        "Moderna sala con detalles en mármol verde y madera noble. Versátil para convenciones, lanzamientos de producto y workshops.",
      aforoCocktail: 150,
      aforoBanquete: 100,
      aforoEscuela: 90,
      aforoAuditorio: 130,
      dimensionesM2: 280,
      alturaTechoM: 4.0,
      equipamiento: [
        "Sistema de sonido Yamaha",
        "Proyector láser 4K",
        "Videoconferencia integrada",
        "Iluminación regulable",
      ],
      imagenPrincipal: "/placeholders/salon-jade.jpg",
      galeria: ["/placeholders/salon-jade-1.jpg"],
      tourUrl: null,
      precioBase: 4800,
    },
    {
      slug: "terraza-aurea",
      nombre: "Terraza Áurea",
      descripcion:
        "Espacio al aire libre con vista al jardín. Ideal para cócteles, recepciones y eventos de temporada.",
      aforoCocktail: 200,
      aforoBanquete: 120,
      aforoEscuela: 0,
      aforoAuditorio: 150,
      dimensionesM2: 350,
      alturaTechoM: 0,
      equipamiento: [
        "Sonido ambiental impermeable",
        "Pérgola climatizada",
        "Iluminación de jardín",
        "Barra móvil de coctelería",
      ],
      imagenPrincipal: "/placeholders/terraza-aurea.jpg",
      galeria: ["/placeholders/terraza-aurea-1.jpg"],
      tourUrl: null,
      precioBase: 6200,
    },
    {
      slug: "salon-pequeno-opalo",
      nombre: "Salón Ópalo",
      descripcion:
        "Sala íntima para reuniones ejecutivas y cenas privadas. Ambiente acogedor con acabados en tonos perla.",
      aforoCocktail: 40,
      aforoBanquete: 30,
      aforoEscuela: 25,
      aforoAuditorio: 35,
      dimensionesM2: 85,
      alturaTechoM: 3.2,
      equipamiento: [
        "Pantalla OLED 65''",
        "Sonido integrado",
        "Iluminación cálida regulable",
        "Mesa de juntas ejecutiva",
      ],
      imagenPrincipal: "/placeholders/salon-opalo.jpg",
      galeria: ["/placeholders/salon-opalo-1.jpg"],
      tourUrl: null,
      precioBase: 1800,
    },
  ];

  for (const salon of salones) {
    await prisma.salon.upsert({
      where: { slug: salon.slug },
      update: salon,
      create: salon,
    });
    console.log(`  ✓ Salón: ${salon.nombre}`);
  }

  console.log("\n🍽️  [LEGADO B2B] Sembrando catering...");

  const itemsCatering = [
    // ENTRADAS
    {
      categoria: CategoriaCatering.ENTRADA,
      nombre: "Carpaccio de wagyu con trufa negra",
      descripcion:
        "Finas láminas de wagyu A5, aceite de trufa negra, lascas de parmesano de 24 meses y rúcula silvestre.",
      precioUnitario: 85,
      maridajeSugerido: "Champagne Brut Rosé",
    },
    {
      categoria: CategoriaCatering.ENTRADA,
      nombre: "Tartar de atún rojo con yuzu",
      descripcion:
        "Atún rojo de aleta amarilla, emulsión de yuzu, aguacate y semillas de sésamo tostado.",
      precioUnitario: 72,
      maridajeSugerido: "Sauvignon Blanc Marlborough",
    },
    {
      categoria: CategoriaCatering.ENTRADA,
      nombre: "Raviolis de langostinos en bisque",
      descripcion:
        "Relleno de langostinos tigre, bisque de crustáceos, espuma de azafrán y cebollín.",
      precioUnitario: 68,
      maridajeSugerido: "Chardonnay Bourgogne",
    },
    // FONDOS
    {
      categoria: CategoriaCatering.FONDO,
      nombre: "Lomo saltado de res premium",
      descripcion:
        "Lomo de res, cebolla caramelizada, tomate cherry, papas nativas al hierro, arroz jazmín.",
      precioUnitario: 120,
      maridajeSugerido: "Malbec argentino",
    },
    {
      categoria: CategoriaCatering.FONDO,
      nombre: "Salmón en costra de pistacho",
      descripcion:
        "Salmón atlántico con costra de pistacho, puré de camote, espárragos y beurre blanc.",
      precioUnitario: 140,
      maridajeSugerido: "Pinot Noir de Borgoña",
    },
    {
      categoria: CategoriaCatering.FONDO,
      nombre: "Magret de pato a la naranja",
      descripcion:
        "Magret de pato glaseado, salsa de naranja y oporto, papas confitadas.",
      precioUnitario: 155,
      maridajeSugerido: "Ribera del Duero Crianza",
    },
    // POSTRES
    {
      categoria: CategoriaCatering.POSTRE,
      nombre: "Soufflé de chocolate Valrhona",
      descripcion:
        "Soufflé tibio de chocolate 70%, helado de vainilla de Madagascar.",
      precioUnitario: 55,
      maridajeSugerido: "Oporto Tawny 20 años",
    },
    {
      categoria: CategoriaCatering.POSTRE,
      nombre: "Tarta de limón y merengue",
      descripcion:
        "Tarta con curd de limón de Amalfi, merengue tostado y sorbete de frambuesa.",
      precioUnitario: 48,
      maridajeSugerido: "Moscato d'Asti",
    },
    // MARIDAJES
    {
      categoria: CategoriaCatering.MARIDAJE,
      nombre: "Champagne Brut Rosé (botella)",
      descripcion: "Champagne de autor, notas de fresa silvestre y brioche.",
      precioUnitario: 480,
    },
    {
      categoria: CategoriaCatering.MARIDAJE,
      nombre: "Malbec argentino (botella)",
      descripcion: "Malbec de guarda, notas de ciruela y especias.",
      precioUnitario: 220,
    },
    {
      categoria: CategoriaCatering.MARIDAJE,
      nombre: "Sauvignon Blanc Marlborough (botella)",
      descripcion: "Vino blanco fresco, notas cítricas y herbáceas.",
      precioUnitario: 180,
    },
    // COCTELERÍA
    {
      categoria: CategoriaCatering.COCTEL,
      nombre: "Estación de coctelería de autor (por persona)",
      descripcion:
        "Bartender profesional, 4 cócteles signature, garnish premium, 3 horas de servicio.",
      precioUnitario: 65,
    },
    // MOBILIARIO
    {
      categoria: CategoriaCatering.MOBILIARIO,
      nombre: "Mantelería de lino egipcio (por mesa)",
      descripcion: "Mantel de lino 100% egipcio, color marfil o champagne.",
      precioUnitario: 45,
    },
    {
      categoria: CategoriaCatering.MOBILIARIO,
      nombre: "Vajilla de porcelana Limoges (por persona)",
      descripcion: "Vajilla francesa de porcelana con detalles en oro.",
      precioUnitario: 35,
    },
    {
      categoria: CategoriaCatering.MOBILIARIO,
      nombre: "Centro de mesa floral premium",
      descripcion:
        "Arreglo floral con rosas inglesas, peonías y orquídeas, incluido montaje y desmontaje.",
      precioUnitario: 280,
    },
    {
      categoria: CategoriaCatering.MOBILIARIO,
      nombre: "Iluminación temática LED (por evento)",
      descripcion:
        "Diseño de iluminación ambiental personalizado con colores corporativos o temáticos.",
      precioUnitario: 1200,
    },
    // AUDIOVISUAL
    {
      categoria: CategoriaCatering.AUDIOVISUAL,
      nombre: "Pantalla LED adicional 3x2m",
      descripcion: "Pantalla LED P3.9 con soporte, incluye técnico operador.",
      precioUnitario: 2500,
    },
    {
      categoria: CategoriaCatering.AUDIOVISUAL,
      nombre: "Micrófonos inalámbricos Shure (par)",
      descripcion: "Dos micrófonos inalámbricos Shure ULX-D.",
      precioUnitario: 380,
    },
    {
      categoria: CategoriaCatering.AUDIOVISUAL,
      nombre: "Escenario modular adicional (4x3m)",
      descripcion: "Escenario modular con alfombra y faldón negro.",
      precioUnitario: 1800,
    },
  ];

  await prisma.itemCatering.deleteMany({});
  await prisma.itemCatering.createMany({ data: itemsCatering });
  console.log(`  ✓ ${itemsCatering.length} items de catering`);

  console.log("\n👤 [LEGADO B2B] Sembrando AdminUsers...");

  const adminHash = await bcrypt.hash("admin123", 10);
  const ejecutivoHash = await bcrypt.hash("ejecutivo123", 10);

  await prisma.adminUser.upsert({
    where: { email: "admin@hotel.com" },
    update: {},
    create: {
      email: "admin@hotel.com",
      nombre: "Administrador General",
      passwordHash: adminHash,
      rol: "ADMIN",
    },
  });

  await prisma.adminUser.upsert({
    where: { email: "ejecutivo@hotel.com" },
    update: {},
    create: {
      email: "ejecutivo@hotel.com",
      nombre: "Ejecutivo de Ventas",
      passwordHash: ejecutivoHash,
      rol: "EJECUTIVO",
    },
  });
  console.log("  ✓ 2 AdminUsers (admin@hotel.com / ejecutivo@hotel.com)");

  console.log("\n📋 [LEGADO B2B] Sembrando Propuesta demo...");

  const salonImperial = await prisma.salon.findUnique({
    where: { slug: "salon-imperial" },
  });

  if (salonImperial) {
    await prisma.propuesta.upsert({
      where: { codigo: "EV-0001" },
      update: {},
      create: {
        codigo: "EV-0001",
        estado: "ENVIADA",
        salonId: salonImperial.id,
        tipoEvento: "BODA",
        fechaEvento: new Date("2026-12-15T19:00:00"),
        horaEvento: "19:00",
        numInvitados: 200,
        clienteNombre: "María González",
        clienteEdad: 32,
        clienteTelefono: "+51987654321",
        clienteEmail: "maria.gonzalez@example.com",
        clienteDocumento: "12345678",
        subtotal: 42000,
        igv: 7560,
        total: 49560,
        notasInternas: "Cliente prefiere tonos champagne y blancos.",
      },
    });
    console.log("  ✓ Propuesta demo EV-0001");
  }

  // ============================================================
  // PARTE 2 — TICKETING PREMIUM (NUEVO)
  // ============================================================

  console.log("\n\n🎭 [TICKETING] Sembrando roles...");

  const roles: { name: RoleName; description: string }[] = [
    { name: "SUPERADMIN", description: "Acceso total al sistema" },
    { name: "COORDINATOR", description: "Gestiona eventos, confirma pagos y escanea" },
    { name: "SCANNER", description: "Solo escanea QRs en puerta" },
    { name: "WAITER", description: "Entrega productos en el salón" },
    { name: "CONSUMER", description: "Cliente final que compra tickets" },
  ];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
    console.log(`  ✓ Rol: ${role.name}`);
  }

  console.log("\n🔐 [TICKETING] Sembrando usuarios staff...");

  const superadminRole = await prisma.role.findUnique({ where: { name: "SUPERADMIN" } });
  const coordinatorRole = await prisma.role.findUnique({ where: { name: "COORDINATOR" } });
  const scannerRole = await prisma.role.findUnique({ where: { name: "SCANNER" } });
  const waiterRole = await prisma.role.findUnique({ where: { name: "WAITER" } });

  if (!superadminRole || !coordinatorRole || !scannerRole || !waiterRole) {
    throw new Error("Roles no encontrados. Abortando seed de staff.");
  }

  const superadminHash = await bcrypt.hash("SuperAdmin2026!", 10);
  const coordinatorHash = await bcrypt.hash("Coord2026!", 10);
  const scannerHash = await bcrypt.hash("Scanner2026!", 10);
  const waiterHash = await bcrypt.hash("Waiter2026!", 10);

  await prisma.user.upsert({
    where: { email: "superadmin@ghl.com" },
    update: { roleId: superadminRole.id, isActive: true },
    create: {
      email: "superadmin@ghl.com",
      name: "Super Administrador",
      passwordHash: superadminHash,
      roleId: superadminRole.id,
      emailVerified: new Date(),
    },
  });
  console.log("  ✓ SUPERADMIN: superadmin@ghl.com / SuperAdmin2026!");

  await prisma.user.upsert({
    where: { email: "coordinador@ghl.com" },
    update: { roleId: coordinatorRole.id, isActive: true },
    create: {
      email: "coordinador@ghl.com",
      name: "Coordinador de Eventos",
      passwordHash: coordinatorHash,
      roleId: coordinatorRole.id,
      emailVerified: new Date(),
    },
  });
  console.log("  ✓ COORDINATOR: coordinador@ghl.com / Coord2026!");

  await prisma.user.upsert({
    where: { email: "scanner@ghl.com" },
    update: { roleId: scannerRole.id, isActive: true },
    create: {
      email: "scanner@ghl.com",
      name: "Seguridad Puerta",
      passwordHash: scannerHash,
      roleId: scannerRole.id,
      emailVerified: new Date(),
    },
  });
  console.log("  ✓ SCANNER: scanner@ghl.com / Scanner2026!");

  await prisma.user.upsert({
    where: { email: "mozo@ghl.com" },
    update: { roleId: waiterRole.id, isActive: true },
    create: {
      email: "mozo@ghl.com",
      name: "Mozo de Salón",
      passwordHash: waiterHash,
      roleId: waiterRole.id,
      emailVerified: new Date(),
    },
  });
  console.log("  ✓ WAITER: mozo@ghl.com / Waiter2026!");

  console.log("\n🏛️ [TICKETING] Sembrando Venue...");
  let venue = await prisma.venue.findFirst({
    where: { name: "Salón Los Uros" },
  });
  if (venue) {
    venue = await prisma.venue.update({
      where: { id: venue.id },
      data: {
        capacity: 200,
        description: "Salón principal con vista al lago.",
        referenceImages: ["/images/fondo-hotel.jpg"],
      },
    });
  } else {
    venue = await prisma.venue.create({
      data: {
        name: "Salón Los Uros",
        capacity: 200,
        description: "Salón principal con vista al lago.",
        referenceImages: ["/images/fondo-hotel.jpg"],
      },
    });
  }
  console.log(`  ✓ Venue: ${venue.name}`);

  console.log("\n🍽️ [TICKETING] Sembrando Catálogo de Productos...");
  const catalogItems = [
    { name: "Ceviche Clásico", category: "FONDO" as const, basePrice: 35, imageUrl: "/images/1.jpg" },
    { name: "Pachamanca para 2", category: "FONDO" as const, basePrice: 89, imageUrl: "/images/2.jpg" },
    { name: "Copa de Espumante", category: "BEBIDA" as const, basePrice: 25, imageUrl: "/images/poster1.png" },
    { name: "Menú Infantil", category: "FONDO" as const, basePrice: 45, imageUrl: "/images/poster2.png" },
  ];

  for (const item of catalogItems) {
    const existing = await prisma.catalogItem.findFirst({
      where: { name: item.name },
    });
    if (existing) {
      await prisma.catalogItem.update({
        where: { id: existing.id },
        data: item,
      });
    } else {
      await prisma.catalogItem.create({ data: item });
    }
  }
  console.log(`  ✓ ${catalogItems.length} productos en catálogo`);

  console.log("\n🎉 [TICKETING] Sembrando evento demo...");

  // Fechas futuras: la home solo muestra eventos PUBLISHED con startsAt >= ahora.
  const startsAt = new Date("2027-06-19T19:00:00-05:00");
  const endsAt = new Date("2027-06-20T02:00:00-05:00");
  const scanStartTime = new Date("2027-06-19T18:00:00-05:00");
  const scanEndTime = new Date("2027-06-20T01:00:00-05:00");

  const eventData = {
    prefix: "GALA",
    title: "Gala Andina 2026",
    description:
      "Evento de prueba con zonas VIP y General para validar venta, QR, escaneo y reportes.",
    type: "CONCIERTO" as const,
    accessModel: "TICKETED" as const,
    coverImage: "/images/fondo-hotel.jpg",
    posterImage: "/images/poster1.png",
    bannerImage: "/images/fondo-hotel.jpg",
    startsAt,
    endsAt,
    status: "PUBLISHED" as const,
    maxCapacity: 250,
    venueId: venue.id,
    scanStartTime,
    scanEndTime,
    requireSecurityScan: true,
  };

  const evento = await prisma.event.upsert({
    where: { slug: "gala-andina-2026" },
    update: eventData,
    create: {
      slug: "gala-andina-2026",
      ...eventData,
    },
  });
  console.log(`  ✓ Evento: ${evento.title} (${evento.startsAt.toISOString()})`);

  const zonas = [
    { name: "VIP", price: 350, capacity: 50, color: "#C5A059", order: 1 },
    { name: "General", price: 180, capacity: 150, color: "#0F4C81", order: 2 },
  ];

  for (const zona of zonas) {
    await prisma.eventZone.upsert({
      where: {
        eventId_name: { eventId: evento.id, name: zona.name },
      },
      update: {
        price: zona.price,
        capacity: zona.capacity,
        color: zona.color,
        order: zona.order,
        type: "ZONA",
        isActive: true,
      },
      create: {
        eventId: evento.id,
        name: zona.name,
        price: zona.price,
        capacity: zona.capacity,
        color: zona.color,
        order: zona.order,
        type: "ZONA",
      },
    });
    console.log(`  ✓ Zona: ${zona.name} (S/ ${zona.price})`);
  }

  const productosEvento = [
    { catalogName: "Ceviche Clásico", customPrice: 40 },
    { catalogName: "Copa de Espumante", customPrice: 30 },
  ];

  for (const prod of productosEvento) {
    const catalogItem = await prisma.catalogItem.findFirst({ where: { name: prod.catalogName } });
    if (catalogItem) {
      const existing = await prisma.eventProduct.findFirst({
        where: { eventId: evento.id, catalogItemId: catalogItem.id },
      });
      if (existing) {
        await prisma.eventProduct.update({
          where: { id: existing.id },
          data: { customPrice: prod.customPrice, stock: 100, isIncluded: true },
        });
      } else {
        await prisma.eventProduct.create({
          data: {
            eventId: evento.id,
            catalogItemId: catalogItem.id,
            customPrice: prod.customPrice,
            stock: 100,
            isIncluded: true,
          },
        });
      }
      console.log(`  ✓ Producto vinculado: ${prod.catalogName}`);
    }
  }

  console.log("\n✅ Seed completado.\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });