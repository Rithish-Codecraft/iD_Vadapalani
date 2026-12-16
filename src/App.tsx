import { useEffect, useState } from 'react';
import { ChefHat, QrCode, UtensilsCrossed } from 'lucide-react';
import { CustomerView } from './components/CustomerView';
import { ManagerDashboard } from './components/ManagerDashboard';
import { QrGeneratorView } from './components/QrGeneratorView';
import { fetchOrders } from './services/orderService';

type RoutePath = '/' | '/manager' | '/qr';

function parseLocation(): { route: RoutePath; tableNumber: string } {
  const path = window.location.pathname;
  let route: RoutePath = '/';
  if (path.startsWith('/manager')) route = '/manager';
  else if (path.startsWith('/qr')) route = '/qr';

  const params = new URLSearchParams(window.location.search);
  const rawTable = params.get('table') ?? '01';
  const cleaned = rawTable.replace(/\D/g, '') || '1';
  const tableNumber = cleaned.padStart(2, '0');
  return { route, tableNumber };
}

export function App() {
  const [loc, setLoc] = useState(parseLocation);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const onPop = () => setLoc(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    let active = true;
    const pollPending = async () => {
      const orders = await fetchOrders();
      if (!active) return;
      setPendingCount(orders.filter((o) => o.status !== 'delivered').length);
    };
    pollPending();
    const timer = window.setInterval(pollPending, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const navigate = (route: RoutePath, tableNumber = loc.tableNumber) => {
    const search = route === '/' ? `?table=${tableNumber}` : '';
    const nextUrl = `${route}${search}`;
    window.history.pushState({}, '', nextUrl);
    setLoc({ route, tableNumber });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0]">
      {/* Prototype Role Switcher Top Bar */}
      <nav className="no-print sticky top-0 z-40 border-b border-[#E8DFD1] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#8B261D] font-display text-sm font-bold text-white">
              iD
            </span>
            <span className="hidden text-xs font-bold text-[#231915] sm:inline">
              iD Vadapalani Prototype
            </span>
          </button>

          <div className="flex items-center gap-1 rounded-xl bg-[#FAF6F0] p-1 border border-[#E8DFD1]">
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                loc.route === '/'
                  ? 'bg-[#8B261D] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#231915]'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Customer Menu
            </button>

            <button
              type="button"
              onClick={() => navigate('/manager')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                loc.route === '/manager'
                  ? 'bg-[#8B261D] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#231915]'
              }`}
            >
              <ChefHat className="h-3.5 w-3.5" />
              Manager &amp; Kitchen
              {pendingCount > 0 && (
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    loc.route === '/manager'
                      ? 'bg-white text-[#8B261D]'
                      : 'bg-[#8B261D] text-white'
                  }`}
                >
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/qr')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                loc.route === '/qr'
                  ? 'bg-[#8B261D] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#231915]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Table QRs
            </button>
          </div>
        </div>
      </nav>

      {/* Active Route View */}
      <main>
        {loc.route === '/' && (
          <CustomerView
            tableNumber={loc.tableNumber}
            onChangeTable={(t) => navigate('/', t)}
          />
        )}
        {loc.route === '/manager' && <ManagerDashboard />}
        {loc.route === '/qr' && <QrGeneratorView onOpenTable={(t) => navigate('/', t)} />}
      </main>
    </div>
  );
}

export default App;
