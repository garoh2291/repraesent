/**
 * Spanish for the customer's own appointment page (/booking/:token) only.
 *
 * The app speaks EN/DE/FR/NL; forms and appointment messages also speak
 * Spanish (and Armenian and Czech, see public-hy.ts / public-cs.ts), so a
 * customer who booked in Spanish lands on this page from a Spanish email.
 * These are the words this page and its time picker use — formal register
 * (usted), like the emails. Added to i18next on that route.
 */
export const PUBLIC_BOOKING_ES = {
  appointmentBook: {
    public: {
      metaTitle: "Su cita",
      invalidTitle: "Este enlace ya no es válido",
      invalidBody: "Puede que haya caducado después de la cita. Para cambios, contacte directamente con la empresa.",
      taken: "Esta hora ya está ocupada. Elija otra, por favor.",
      tooMany: "Demasiados cambios en poco tiempo. Inténtelo de nuevo en unos minutos.",
      failed: "No ha funcionado. Inténtelo de nuevo o contacte directamente con la empresa.",
      tooLate: "Queda muy poco tiempo para la cita para cambiarla aquí. Contacte directamente con {{business}}.",
      notAllowed: "Para cambiar esta cita, contacte directamente con {{business}}.",
      cancelledTitle: "Su cita está cancelada",
      title: "Su cita",
      join: "Unirse en línea",
      confirmed: "Ha confirmado que vendrá",
      pickNew: "Elija una nueva hora",
      back: "Atrás",
      moveConfirm: "Cambiar mi cita",
      cancelTitle: "¿Cancelar esta cita?",
      reason: "¿Quiere indicar un motivo? (opcional)",
      keep: "Mantener",
      cancelConfirm: "Sí, cancelar",
      willCome: "Sí, vendré",
      move: "Elegir otra hora",
      cancel: "Cancelar la cita",
    },
    form: {
      calendarOff: "Este calendario está desactivado y no ofrece horarios.",
      day: "Día",
      noTimes: "No hay horarios libres este día. Elija otro día, por favor.",
      otherTime: "Otra hora…",
      otherTimeHint: "Fuera de los horarios libres: habrá que confirmarla.",
      time: "Hora",
      wholeDayLabel: "Todo el día",
    },
    wholeDay: "Todo el día",
  },
  dayField: {
    tomorrow: "Mañana",
    inTwoDays: "En 2 días",
    nextWeek: "La próxima semana",
    placeholder: "Escriba una fecha, p. ej. 30/9",
    aria: "Fecha",
    openCalendar: "Abrir calendario",
    invalid: "No es una fecha a partir de hoy.",
  },
  tracking: {
    footer: "Funciona con Repraesent",
  },
} as const;
