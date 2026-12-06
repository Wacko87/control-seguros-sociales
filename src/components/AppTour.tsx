'use client';

import React, { useEffect, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { driver, type DriveStep, type Config } from 'driver.js';
import 'driver.js/dist/driver.css';

export const TOUR_STORAGE_KEY = 'control_ss_tour_completed_v1';

export function AppTourController() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const runStage = useCallback(
    (currentPath: string) => {
      let steps: DriveStep[] = [];
      let nextUrl: string | null = null;
      let nextLabel = 'Siguiente →';
      let doneLabel = '¡Continuar!';

      if (currentPath === '/') {
        // STAGE 1: Control Mensual
        nextUrl = '/empresas?tour=continue';
        nextLabel = 'Siguiente →';
        doneLabel = 'Ir a Empresas →';
        steps = [
          {
            element: '[data-tour="tour-period"]',
            popover: {
              title: '📅 1/6: Periodo y Fases TGSS',
              description:
                'Aquí seleccionas el mes y año que estás liquidando. El semáforo de colores te informa en vivo de las fases oficiales de la Seguridad Social: Fase 1 (Bases días 1-15), Fase 2 (Domiciliaciones bancarias días 16-22) y Fase 3 (Pago electrónico hasta fin de mes).',
              side: 'bottom',
              align: 'start',
            },
          },
          {
            element: '[data-tour="tour-my-pending"]',
            popover: {
              title: '🎯 2/6: Mi Cartera Pendiente (1 Clic)',
              description:
                '¡El botón más útil para el día a día! Con un solo clic aíslas únicamente tus empresas asignadas que tienen casillas pendientes de liquidar este mes, limpiando la pantalla de ruido.',
              side: 'bottom',
              align: 'center',
            },
          },
          {
            element: '[data-tour="tour-team-progress"]',
            popover: {
              title: '📊 3/6: Avance y Carga del Equipo',
              description:
                'Visualiza el progreso de cada compañera en vivo: cuántas empresas tiene asignadas y su porcentaje de liquidación completado. Puedes pulsar sobre el nombre de cualquiera para ver únicamente sus empresas.',
              side: 'bottom',
              align: 'start',
            },
          },
          {
            element: '[data-tour="tour-search-filters"]',
            popover: {
              title: '🔍 4/6: Buscador Inteligente y Filtros',
              description:
                'Encuentra al instante cualquier empresa escribiendo su nombre, CIF, CCC o teléfono (sin preocuparte por tildes o mayúsculas). Pulsa la tecla "/" o "Ctrl+K" en cualquier momento para saltar directo a buscar.',
              side: 'top',
              align: 'start',
            },
          },
          {
            element: '[data-tour="tour-controls-grid"]',
            popover: {
              title: '⌨️ 5/6: Casillas y Atajos de Teclado',
              description:
                'Haz clic en cualquier casilla para marcarla (se guarda al instante). ¡Atajo estilo Excel!: Puedes desplazarte entre casillas con las flechas del teclado (← ↑ → ↓) y marcar o desmarcar pulsando la barra espaciadora.',
              side: 'top',
              align: 'start',
            },
          },
          {
            element: '[data-tour="nav-empresas"]',
            popover: {
              title: '🏢 6/6: Continuar a Directorio de Empresas',
              description:
                '¡Hemos terminado el recorrido del Control Mensual! Pulsa en "Ir a Empresas" para conocer cómo registrar y organizar la cartera de clientes de la asesoría.',
              side: 'bottom',
              align: 'center',
            },
          },
        ];
      } else if (currentPath === '/empresas') {
        // STAGE 2: Directorio de Empresas
        nextUrl = '/convenios?tour=continue';
        nextLabel = 'Siguiente →';
        doneLabel = 'Ir a Convenios →';
        steps = [
          {
            element: '[data-tour="empresas-header"]',
            popover: {
              title: '🏢 1/5: Directorio Central de Clientes',
              description:
                'En este módulo se gestiona todo el catálogo de empresas clientes de la asesoría. Cada empresa tiene asignado su código de cuenta de cotización (CCC), convenio colectivo, modalidad de pago y trabajadora responsable.',
              side: 'bottom',
              align: 'start',
            },
          },
          {
            element: '[data-tour="empresas-quick-toggle"]',
            popover: {
              title: '👤 2/5: Filtro Rápido de Cartera',
              description:
                'Alterna rápidamente entre "Solo mis empresas" para ver tu asignación personal de trabajo o "Ver todas las empresas" para consultar la cartera global del despacho.',
              side: 'bottom',
              align: 'start',
            },
          },
          {
            element: '[data-tour="empresas-add-btn"]',
            popover: {
              title: '➕ 3/5: Alta de Nueva Empresa',
              description:
                'Registra nuevas empresas clientes indicando su CIF, nombre mercantil, teléfono para avisos de WhatsApp, convenio colectivo aplicable y modalidad de pago (Transferencia o Domiciliación Bancaria).',
              side: 'bottom',
              align: 'end',
            },
          },
          {
            element: '[data-tour="empresas-table"]',
            popover: {
              title: '📋 4/5: Ficha y Copia Rápida de CCC',
              description:
                'Edita los datos de cualquier empresa pulsando el icono del lápiz. Además, haz clic sobre el código CCC para copiarlo automáticamente al portapapeles y pegarlo en SILTRA sin teclear.',
              side: 'top',
              align: 'start',
            },
          },
          {
            element: '[data-tour="nav-convenios"]',
            popover: {
              title: '📋 5/5: Continuar a Convenios y Controles',
              description:
                '¡Directorio de empresas dominado! Pasemos a Convenios y Controles para ver cómo se configuran las casillas de liquidación de cada sector.',
              side: 'bottom',
              align: 'center',
            },
          },
        ];
      } else if (currentPath === '/convenios') {
        // STAGE 3: Convenios y Controles Mensuales
        nextUrl = '/ajustes?tour=continue';
        nextLabel = 'Siguiente →';
        doneLabel = 'Ir a Ajustes →';
        steps = [
          {
            element: '[data-tour="convenios-header"]',
            popover: {
              title: '📋 1/4: Convenios Colectivos',
              description:
                'En este módulo se configuran los sectores con los que trabaja la asesoría (Agricultura, Comercio, Hostelería, Manipulado, etc.) y las casillas de liquidación que aplican a cada uno.',
              side: 'bottom',
              align: 'start',
            },
          },
          {
            element: '[data-tour="convenios-list"]',
            popover: {
              title: '🎨 2/4: Catálogo y Colores de Convenio',
              description:
                'Cada convenio cuenta con un color único que lo identifica visualmente en toda la aplicación. Los administradores pueden añadir nuevos convenios o editar los existentes con un clic.',
              side: 'right',
              align: 'start',
            },
          },
          {
            element: '[data-tour="convenios-controls-editor"]',
            popover: {
              title: '✅ 3/4: Controles Mensuales y Jornadas Reales',
              description:
                'Aquí defines qué columnas mensuales tiene cada convenio (Borrador, DCL/RCL, Confirmación, Domiciliación, etc.). En Agricultura, el control de Jornadas Reales activa de forma inteligente los botones de WhatsApp para solicitar las jornadas a los clientes que no las han enviado.',
              side: 'left',
              align: 'start',
            },
          },
          {
            element: '[data-tour="nav-ajustes"]',
            popover: {
              title: '⚙️ 4/4: Continuar a Equipo y Ajustes',
              description:
                '¡Excelente! Para terminar el recorrido completo, echemos un vistazo a los Ajustes generales de la aplicación: personalización de mensajes de WhatsApp y seguridad.',
              side: 'bottom',
              align: 'center',
            },
          },
        ];
      } else if (currentPath === '/ajustes') {
        // STAGE 4: Equipo y Ajustes
        nextUrl = '/?tour=done';
        nextLabel = 'Siguiente →';
        doneLabel = '¡Completar Tour! 🚀';
        steps = [
          {
            element: '[data-tour="ajustes-my-profile"]',
            popover: {
              title: '🔑 1/4: Mi Perfil y Contraseña',
              description:
                'Aquí puedes consultar tu usuario conectado y cambiar tu contraseña de acceso de forma segura en cualquier momento.',
              side: 'bottom',
              align: 'start',
            },
          },
          {
            element: '[data-tour="ajustes-whatsapp"]',
            popover: {
              title: '📲 2/4: Plantillas de WhatsApp',
              description:
                '¡Una función clave!: Puedes personalizar los textos de los mensajes de WhatsApp predeterminados para el cambio de convenio y la solicitud de jornadas reales, adaptándolos a tu estilo de comunicación.',
              side: 'top',
              align: 'start',
            },
          },
          {
            element: '[data-tour="ajustes-team"]',
            popover: {
              title: '👥 3/4: Perfiles del Equipo',
              description:
                'Supervisa los usuarios del despacho, sus colores identificativos de avatar y el número de empresas asignadas a cada una.',
              side: 'top',
              align: 'start',
            },
          },
          {
            popover: {
              title: '🎉 4/4: ¡Enhorabuena, Tour Completado!',
              description:
                'Ya conoces todas las herramientas y trucos del Control de Seguros Sociales de Asesoría Callejón. Recuerda que puedes volver a abrir esta guía en cualquier momento pulsando el botón "Guía Rápida" en la cabecera.',
            },
          },
        ];
      }

      // Filter steps to those whose targets exist in DOM, or allow modals without element
      const validSteps = steps.filter((step) => {
        if (!step.element) return true;
        if (typeof step.element === 'string') {
          return Boolean(document.querySelector(step.element));
        }
        return true;
      });

      if (validSteps.length === 0) return;

      const config: Config = {
        showProgress: true,
        animate: true,
        allowClose: true,
        stagePadding: 6,
        stageRadius: 12,
        nextBtnText: nextLabel,
        prevBtnText: '← Anterior',
        doneBtnText: doneLabel,
        progressText: 'Paso {{current}} de {{total}}',
        popoverClass: 'control-ss-tour-popover',
        steps: validSteps,
        onNextClick: (element, step, opts) => {
          if (opts.driver.isLastStep()) {
            opts.driver.destroy();
            if (nextUrl) {
              router.push(nextUrl);
            }
          } else {
            opts.driver.moveNext();
          }
        },
        onDestroyed: () => {
          if (currentPath === '/ajustes' || nextUrl === '/?tour=done') {
            try {
              localStorage.setItem(TOUR_STORAGE_KEY, 'true');
            } catch {}
          }
        },
      };

      const driverObj = driver(config);
      driverObj.drive();
    },
    [router]
  );

  const startFullTour = useCallback(() => {
    if (pathname !== '/') {
      router.push('/?tour=continue');
      return;
    }
    setTimeout(() => {
      runStage('/');
    }, 200);
  }, [pathname, router, runStage]);

  useEffect(() => {
    // Listen for custom trigger event from Navbar or buttons
    const onTrigger = () => startFullTour();
    window.addEventListener('trigger-app-tour', onTrigger);
    return () => window.removeEventListener('trigger-app-tour', onTrigger);
  }, [startFullTour]);

  useEffect(() => {
    const tourParam = searchParams?.get('tour');
    const startTourParam = searchParams?.get('startTour');

    if (tourParam === 'continue' || startTourParam === 'true') {
      const timer = setTimeout(() => {
        runStage(pathname);
      }, 350);
      return () => clearTimeout(timer);
    }

    if (tourParam === 'done') {
      try {
        localStorage.setItem(TOUR_STORAGE_KEY, 'true');
      } catch {}
      // Clean query parameter
      router.replace(pathname);
    }
  }, [pathname, searchParams, runStage, router]);

  // First time auto-launch for fresh browsers
  useEffect(() => {
    if (pathname === '/') {
      try {
        const seen = localStorage.getItem(TOUR_STORAGE_KEY);
        if (!seen) {
          const timer = setTimeout(() => {
            const hasSeenNow = localStorage.getItem(TOUR_STORAGE_KEY);
            if (!hasSeenNow) {
              runStage('/');
            }
          }, 1200);
          return () => clearTimeout(timer);
        }
      } catch {}
    }
  }, [pathname, runStage]);

  return null;
}
