import React from 'react';
import { Outlet } from 'react-router-dom';
import { useManagerAccess } from '../../hooks/users/useManagerAccess';
import ForbiddenPage from '../../pages/errors/ForbiddenPage';

/** Strony firm i raportów tylko dla admina i managera. Zwykły użytkownik po wpisaniu adresu widzi „brak dostępu”. */
const RequireManagerAccess: React.FC = () => {
    const access = useManagerAccess();

    if (access === 'loading') {
        return (
            <p role="status" className="animate-pulse p-8 text-center font-segoe-ui text-sm text-slate-500">
                Sprawdzanie uprawnień...
            </p>
        );
    }

    return access === 'allowed' ? <Outlet /> : <ForbiddenPage />;
};

export default RequireManagerAccess;
