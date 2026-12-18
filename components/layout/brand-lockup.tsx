import Image from "next/image";

const signatureWidth = { sm: 144, md: 164, lg: 188 };

export function BrandLockup({
  size = "md",
}: {
  size?: keyof typeof signatureWidth;
}) {
  return (
    <picture className="block shrink-0">
      <source
        media="screen and (width < 40rem)"
        srcSet="/brand/mark.svg"
        width={34}
        height={27}
      />
      <Image
        src="/brand/classtrace.svg"
        alt="ClassTrace"
        width={signatureWidth[size]}
        height={Math.round((signatureWidth[size] * 160) / 875)}
        className="h-auto max-w-none max-sm:w-[34px] print:w-[144px]"
        unoptimized
        loading="eager"
      />
    </picture>
  );
}
