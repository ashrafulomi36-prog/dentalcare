import Link from "next/link";

export function Logo({ name, href = "/", light }: { name: string; href?: string; light?: boolean }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label={`${name} home`}>
      <span className={`flex h-8 w-8 items-center justify-center rounded-md ${light ? "bg-white/10" : "bg-navy"}`}>
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
          <path d="M7.2 3.5c-2 0-3.700 1.600-3.700 4 0 2.100.8 3.200 1.300 5.200.5 2 .6 8 2.100 8 1.200 0 1.300-4.500 2.300-4.500h1.600c1 0 1.100 4.500 2.300 4.500 1.500 0 1.600-6 2.100-8 .5-2 1.300-3.100 1.300-5.200 0-2.400-1.700-4-3.700-4-1.300 0-2 .6-2.700.6s-1.400-.6-2.700-.6Z" transform="translate(1.800 0)" />
        </svg>
      </span>
      <span className={`font-display text-[17px] tracking-tight ${light ? "text-white" : "text-navy"}`}>{name}</span>
    </Link>
  );
}
