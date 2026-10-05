import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { isGuestSession } from '../utils/session';

const REASONS = {
  pdf: {
    title: 'Crea una cuenta para exportar el desk',
    body: 'El reporte PDF es para mesas con identidad. En modo invitado puedes anotar en local, pero el export queda reservado a una cuenta.',
  },
  golive: {
    title: 'Crea una cuenta para salir en vivo',
    body: 'Go Live como host necesita un perfil. Como invitado puedes ver streams y clips sin límite.',
  },
  chats: {
    title: 'Crea una cuenta para escribir en Chats',
    body: 'Puedes leer salas y pins. Los mensajes persistentes y el perfil requieren cuenta — así el desk no se llena de anónimos.',
  },
  notebook: {
    title: 'Crea una cuenta para guardar el journal',
    body: 'El notebook del invitado vive en este navegador. Una cuenta fija el desk si cambias de máquina.',
  },
  default: {
    title: 'Crea una cuenta para guardar tu desk',
    body: 'El modo invitado es para explorar. Registro local (este navegador) conserva watchlist, journal y preferencias.',
  },
};

const DeskAuthContext = createContext({
  session: null,
  isGuest: false,
  requestUpgrade: () => false,
  upgrade: null,
  closeUpgrade: () => {},
  onCreateAccount: () => {},
  reasons: REASONS,
});

export function DeskAuthProvider({ session, onCreateAccount, children }) {
  const [upgrade, setUpgrade] = useState(null);
  const isGuest = isGuestSession(session);

  const requestUpgrade = useCallback(
    (reason = 'default') => {
      if (!isGuest) return false;
      setUpgrade(reason);
      return true;
    },
    [isGuest]
  );

  const value = useMemo(
    () => ({
      session,
      isGuest,
      requestUpgrade,
      upgrade,
      closeUpgrade: () => setUpgrade(null),
      onCreateAccount,
      reasons: REASONS,
    }),
    [session, isGuest, requestUpgrade, upgrade, onCreateAccount]
  );

  return <DeskAuthContext.Provider value={value}>{children}</DeskAuthContext.Provider>;
}

export function useDeskAuth() {
  return useContext(DeskAuthContext);
}

export { REASONS as UPGRADE_REASONS };
