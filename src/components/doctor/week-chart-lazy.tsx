"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/misc";

const Chart = dynamic(() => import("./week-chart").then((m) => m.WeekChart), { ssr: false, loading: () => <Skeleton className="h-44" /> });
export const WeekChartLazy = Chart;
