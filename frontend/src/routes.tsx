import type { ReactElement } from "react";
import { HomePage } from "@/modules/dashboard/pages/HomePage";
import { NotFoundPage } from "@/modules/not-found/pages/NotFoundPage";

export interface AppRoute {
  path: string;
  element: ReactElement;
}

export const appRoutes: AppRoute[] = [
  { path: "/", element: <HomePage /> },
  { path: "*", element: <NotFoundPage /> },
];
