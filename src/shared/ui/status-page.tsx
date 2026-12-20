import { Link } from '@tanstack/react-router';
import { House, RotateCw } from 'lucide-react';
import { TopBar } from './app-shell';
import { Button, buttonVariants } from './button';
import notFound from './not-found.svg';
import routeError from './route-error.svg';

export function StatusPage({ missing = false }: { missing?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="flex flex-1 flex-col items-center justify-center px-4 pt-8 pb-41 text-center lg:pb-46">
        <img width="264" height="116" src={missing ? notFound : routeError} alt="" />
        <h1 className="mt-8 text-2xl leading-10 font-bold text-title lg:text-[28px]">
          {missing ? '找不到這個頁面' : '頁面發生錯誤'}
        </h1>
        <p className="mt-1 text-lg leading-7 text-muted lg:text-base">
          {missing ? '連結可能有誤，或頁面已經移除。' : '請重新載入頁面，再試一次。'}
        </p>
        {missing ? (
          <Link className={buttonVariants({ className: 'mt-8 h-12 w-55 lg:w-48' })} to="/">
            <House aria-hidden="true" />
            回到大廳
          </Link>
        ) : (
          <Button
            className="mt-8 h-12 w-55 lg:w-48"
            onClick={() => {
              window.location.reload();
            }}
          >
            <RotateCw aria-hidden="true" />
            重新載入
          </Button>
        )}
      </main>
    </div>
  );
}
