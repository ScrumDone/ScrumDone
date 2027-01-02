import React from 'react';
import { Outlet } from 'react-router-dom';
import { useAdminAccess, useManagerAccess, type AdminAccess } from '../../hooks/users/useManagerAccess';
import ForbiddenPage from '../../pages/errors/ForbiddenPage';

const AccessOutlet: React.FC<{ access: AdminAccess }> = ({ access }) => {
    if (access === 'loading') {
        return (
            <p role="status" className="animate-pulse p-8 text-center font-segoe-ui text-sm text-slate-500">
                Sprawdzanie uprawnień...
            </p>
        );
    }

    return access === 'denied' ? <ForbiddenPage /> : <Outlet />;
};

/** Strony firm i raportów tylko dla admina i managera. Zwykły użytkownik po wpisaniu adresu widzi „brak dostępu”. */
const RequireManagerAccess: React.FC = () => <AccessOutlet access={useManagerAccess()} />;

/** Panel administratora tylko dla admina. Manager i zwykły użytkownik widzą „brak dostępu”. */
export const RequireAdminAccess: React.FC = () => <AccessOutlet access={useAdminAccess()} />;

export default RequireManagerAccess;
