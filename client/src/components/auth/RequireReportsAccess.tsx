import React from 'react';
import { Outlet } from 'react-router-dom';
import { useReportsAccess } from '../../hooks/users/useReportsAccess';
import ForbiddenPage from '../../pages/errors/ForbiddenPage';

/** Strony raportów tylko dla admina i managera. Zwykły użytkownik po wpisaniu adresu widzi „brak dostępu”. */
const RequireReportsAccess: React.FC = () => {
    const access = useReportsAccess();

    if (access === 'loading') {
        return (
            <p role="status" className="animate-pulse p-8 text-center font-segoe-ui text-sm text-slate-500">
                Sprawdzanie uprawnień...
            </p>
        );
    }

    return access === 'allowed' ? <Outlet /> : <ForbiddenPage />;
};

export default RequireReportsAccess;
