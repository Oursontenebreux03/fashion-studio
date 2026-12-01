import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun } from "lucide-react";
import { describeCode } from "@/lib/weather";

const ICONS = { sun: Sun, partly: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: Snowflake, storm: CloudLightning };

export function WeatherIcon({ code, className }: { code: number; className?: string }) {
  const { kind, label } = describeCode(code);
  const Icon = ICONS[kind];
  return <Icon className={className} strokeWidth={1.5} aria-label={label} />;
}
