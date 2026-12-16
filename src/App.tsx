import { useEffect, useState } from 'react';
import { CustomerApp } from './apps/CustomerApp';
import { ManagerApp } from './apps/ManagerApp';
import { OwnerApp } from './apps/OwnerApp';

type PortalRoute = 'customer' | 'manager' | 'owner';

function resolveRoute(): PortalRoute {
  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/manager')) return 'manager';
  if (path.startsWith('/owner')) return 'owner';
  return 'customer';
}

export function App() {
  const [route, setRoute] = useState<PortalRoute>(resolveRoute);

  useEffect(() => {
    const onPop = () => setRoute(resolveRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (route === 'manager') return <ManagerApp />;
  if (route === 'owner') return <OwnerApp />;
  return <CustomerApp />;
}

export default App;
