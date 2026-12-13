# -EventStack
Plataforma open-source de inscripción a eventos, facturación multi-moneda y check-in QR con React + Firebase.
# EventStack — Plataforma Open-Source de Eventos, Facturación Multi-Moneda y Check-in QR

**EventStack** es una aplicación web open-source (Licencia GPLv3) construida con **React + Vite + Tailwind CSS + Firebase** diseñada para organizaciones sin fines de lucro (ONGs), iglesias y eventos comunitarios.

## Características Principales

* **Registro Público + Pase QR:** Formulario sin tarifas expuestas, carga opcional de comprobante bancario (`JPG/PNG/WEBP`, $\le 5\text{ MB}$), verificación anti-bots con **Cloudflare Turnstile**, bloqueo atómico anti-duplicados (SHA-256) y descarga instantánea del Pase QR en PNG.
* **Control de Acceso por Roles (RBAC Real):**
  * `super_admin`: Acceso total (Inscritos, Facturación, Gestión de Equipo y Escáner).
  * `facturacion`: Validación de comprobantes, catálogo interno multi-moneda (`HNL`, `USD`, `NIO`, `GTQ`, `CRC`, `MXN`) y cierre de caja separado por divisa.
  * `staff`: Acceso exclusivo al Escáner QR en puerta.
  * Bloqueo inmediato en tiempo real para cuentas `archivado`.
* **Escáner QR en Puerta Anti-Duplicados:** Cámara trasera con `html5-qrcode` y transacciones atómicas en Firestore (`runTransaction`) para impedir dobles ingresos simultáneos.
* **Seguridad Endurecida:** Reglas granulares por campo en Firestore, comprobantes privados en Firebase Storage, exportación `.CSV` con neutralización de fórmulas (anti-CSV Injection) y encabezados HTTP estrictos (CSP, HSTS, `X-Frame-Options`).

---

## Despliegue Rápido para ONGs (15 minutos, $0/mes)

### 1. Copiar el repositorio
Haz clic en el botón verde **"Use this template"** → **"Create a new repository"** en GitHub y clona tu copia:

```bash
git clone https://github.com/TU_USUARIO/TU_REPO.git
cd TU_REPO
npm install
