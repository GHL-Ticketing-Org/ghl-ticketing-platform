// app/legal/[slug]/page.tsx
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

const legalContent: Record<string, { title: string; content: string }> = {
  privacidad: {
    title: "Política de Privacidad",
    content: `
Última actualización: ${new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}

En GHL Lago Titicaca (en adelante, "la Empresa"), valoramos tu privacidad y estamos comprometidos con la protección de tus datos personales. Esta política se rige por la Ley N° 29733, Ley de Protección de Datos Personales en el Perú.

1. INFORMACIÓN QUE RECOPILAMOS
Para procesar tu compra de entradas, recopilamos: Nombres y apellidos, Documento Nacional de Identidad (DNI), correo electrónico, número de teléfono y, en caso de facturación, RUC y razón social.

2. FINALIDAD DEL TRATAMIENTO
Los datos recopilados serán utilizados exclusivamente para:
- Emitir y enviar las entradas digitales (códigos QR) al correo proporcionado.
- Validar tu identidad el día del evento.
- Gestionar la logística de la experiencia (ej. menús seleccionados).
- Enviarte comunicaciones relacionadas estrictamente con el evento o futuros eventos organizados por GHL.

3. ALMACENAMIENTO Y SEGURIDAD
Tus datos son almacenados en servidores seguros cifrados. No compartimos tu información personal con terceros ajenos a la organización del evento, salvo obligación legal o para procesar el pago (pasarelas de pago certificadas).

4. TUS DERECHOS
Como titular de tus datos, tienes derecho a ejercer tus derechos de Acceso, Rectificación, Cancelación y Oposición (Derechos ARCO). Para ello, puedes enviar un correo a: privacidad@ghltiticaca.com
    `
  },
  cookies: {
    title: "Política de Cookies",
    content: `
Última actualización: ${new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}

Nuestro sitio web utiliza cookies y tecnologías similares para garantizar el correcto funcionamiento de la plataforma de venta de entradas y mejorar tu experiencia.

1. ¿QUÉ SON LAS COOKIES?
Son pequeños archivos de texto que se almacenan en tu navegador al visitar nuestra web.

2. TIPOS DE COOKIES QUE UTILIZAMOS
- Estrictamente necesarias: Permiten la navegación y el proceso de checkout (ej. mantener las entradas en tu carrito).
- Analíticas: Nos ayudan a entender cómo los usuarios interactúan con la página (ej. qué eventos son más vistos) para mejorar el servicio.
- De marketing: Utilizadas para mostrarte publicidad relevante en otras plataformas.

3. CONTROL DE COOKIES
Puedes configurar tu navegador para rechazar o eliminar las cookies. Sin embargo, si desactivas las cookies necesarias, es posible que no puedas completar el proceso de compra.
    `
  },
  terminos: {
    title: "Términos y Condiciones",
    content: `
Última actualización: ${new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}

Al adquirir una entrada para los eventos organizados por GHL Lago Titicaca, el comprador y/o portador acepta los siguientes términos:

1. VALIDEZ DE LA ENTRADA
Cada entrada cuenta con un código QR único e intransferible. Este será escaneado en la puerta del evento. Queda estrictamente prohibida la duplicación, alteración o reventa no autorizada del boleto. La Empresa se reserva el derecho de admisión y puede denegar el ingreso si sospecha fraude.

2. POLÍTICA DE CAMBIOS Y REEMBOLSOS
- No se realizan devoluciones ni cambios de fecha, salvo en caso de cancelación definitiva del evento por parte de la organización.
- En caso de cancelación por la Empresa, se procederá con la devolución del 100% del valor de la entrada en un plazo máximo de 15 días hábiles, comunicado a través de los canales oficiales.
- La reprogramación del evento (cambio de fecha/hora) no da derecho a reembolso.

3. ACCESO AL RECINTO Y EDAD
- El día del evento, el titular deberá presentar su DNI físico original junto con el código QR.
- Los menores de edad deberán ingresar acompañados por un adulto responsable.
- La organización no se hace responsable por la pérdida de pertenencias durante el evento.

4. LOGÍSTICA Y MENÚS
Las selecciones de menú (ej. "Menú de 3 tiempos", "Bebida adicional") están sujetas a disponibilidad y deben ser canjeadas en los stands asignados el día del evento. Las restricciones alimentarias deben ser notificadas con un mínimo de 48 horas de anticipación a la organización.

5. DERECHOS DE IMAGEN
El portador de la entrada autoriza a GHL Lago Titicaca la captación de fotografías y videos durante el evento, que podrán ser utilizados con fines promocionales en sus canales oficiales.
    `
  },
  "libro-reclamaciones": {
    title: "Libro de Reclamaciones",
    content: `
Última actualización: ${new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}

De conformidad con el artículo 150° del Código de Protección y Defensa del Consumidor (Ley N° 29571) y el Decreto Supremo N° 011-2011-PCM, GHL Lago Titicaca cuenta con un Libro de Reclamaciones Virtual.

1. ¿CÓMO PRESENTAR UN RECLAMO?
Si tienes un reclamo (disconformidad con el servicio) o una queja (malestar con el trato del personal), puedes contactarnos directamente. 

2. CANALES DE ATENCIÓN
Debido a la naturaleza del servicio digital, para presentar tu reclamo, por favor envía un correo formal a: reclamaciones@ghltiticaca.com indicando:
- Nombres y apellidos completos.
- DNI.
- Detalle del reclamo/queja.
- Número de orden o código de boleto.

3. PLAZOS DE ATENCIÓN
Una vez recibido el reclamo virtual, GHL Lago Titicaca se compromete a darle respuesta en un plazo máximo de siete (7) días hábiles, y a resolverlo en un plazo máximo de treinta (30) días hábiles, conforme a ley.

**Importante:** La sola presentación del reclamo no impide el ingreso al evento (salvo por razones de seguridad), ni exime al consumidor del pago de las entradas.
    `
  }
};

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pageContent = legalContent[slug];

  if (!pageContent) notFound();

  return (
    <main className="min-h-screen bg-[#F4F6F8] font-sans flex flex-col">
      
      {/* HEADER ÚNICO DEL SITIO */}
      <PublicHeader theme="light" />

      {/* CONTENIDO LEGAL */}
      <div className="pt-40 px-6 flex-grow mb-20">
        <div className="max-w-3xl mx-auto bg-white p-8 md:p-14 shadow-2xl rounded-2xl border-t-4 border-[#0F4C81]">
          
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-[#0F4C81] uppercase tracking-widest hover:text-[#C5A059] transition-colors mb-10">
            <ChevronLeft className="w-4 h-4" /> Volver al inicio
          </Link>

          <div className="flex items-center gap-4 mb-8">
            <div className="bg-[#0F4C81]/10 p-3 rounded-full">
              <ShieldCheck className="w-8 h-8 text-[#0F4C81]" />
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-black text-[#0F4C81] uppercase tracking-tight">
              {pageContent.title}
            </h1>
          </div>

          <div className="text-gray-600 whitespace-pre-line leading-relaxed text-sm md:text-base font-medium space-y-4">
            {pageContent.content}
          </div>

          {/* EL LOGO AQUÍ EN LA TARJETA BLANCA (Reemplazando el ícono de alerta) */}
          <div className="mt-16 pt-10 border-t border-gray-100 flex flex-col items-center justify-center text-center gap-4">
            
            {/* LOGO EN LA HOJA BLANCA */}
            <div className="relative h-14 w-40">
              <Image 
                src="/images/logo-ghl.png" 
                alt="GHL Titicaca" 
                fill 
                className="object-contain" 
              />
            </div>
            
            <p className="text-xs text-gray-400 max-w-md font-medium leading-relaxed">
              GHL Lago Titicaca se compromete a brindar un servicio transparente. Si tienes dudas sobre este documento, escríbenos a nuestro canal de atención al cliente.
            </p>
          </div>

        </div>
      </div>

      <PublicFooter />
    </main>
  );
}