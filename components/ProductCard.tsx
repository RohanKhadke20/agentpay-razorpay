"use client";

import React from "react";
import Image from "next/image";
import { Product } from "@/types/product";
import { Bot, CheckCircle2, AlertTriangle, Sparkles } from "lucide-react";

interface ProductCardProps {
  product: Product;
  onAskAgent: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onAskAgent,
}) => {
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(price);
  };

  const isLowStock = product.inventory <= 8;

  return (
    <article className="glass-panel rounded-lg p-3.5 flex flex-col gap-3 hover:border-primary/50 transition-all duration-200 group relative">
      {/* Product Image & SKU Badge */}
      <div className="relative h-44 w-full rounded bg-surface-container-high overflow-hidden">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent pointer-events-none" />

        {/* Top SKU Badge */}
        <span className="absolute top-2 right-2 bg-surface-dim/85 backdrop-blur-md text-primary font-mono text-[10px] px-2 py-0.5 rounded border border-primary/30 shadow-sm">
          {product.sku}
        </span>

        {/* Category Chip */}
        <span className="absolute bottom-2 left-2 bg-surface-container-lowest/80 backdrop-blur-sm text-on-surface-variant text-[9px] uppercase tracking-wider px-2 py-0.5 rounded font-mono">
          {product.subCategory}
        </span>
      </div>

      {/* Product Info */}
      <div className="flex flex-col gap-1 flex-1">
        <h3 className="font-headline text-sm font-semibold text-on-surface line-clamp-1 group-hover:text-primary transition-colors">
          {product.name}
        </h3>
        <p className="text-on-surface-variant text-xs line-clamp-2 leading-relaxed">
          {product.description}
        </p>

        {/* Price & Stock Indicator */}
        <div className="flex justify-between items-baseline mt-2 pt-2 border-t border-outline-variant/30">
          <div>
            <span className="text-primary font-bold text-base tracking-tight">
              {formatPrice(product.price)}
            </span>
            {product.originalPrice && (
              <span className="text-on-surface-variant/60 text-xs line-through ml-2 font-mono">
                {formatPrice(product.originalPrice)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[10px]">
            {isLowStock ? (
              <span className="flex items-center gap-1 bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full">
                <AlertTriangle className="w-3 h-3" />
                {product.inventory} LEFT
              </span>
            ) : (
              <span className="flex items-center gap-1 bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" />
                IN_STOCK ({product.inventory})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Action Button */}
      <button
        onClick={() => onAskAgent(product)}
        className="w-full mt-1 bg-primary-container text-on-primary-container font-mono text-xs font-bold py-2 px-3 rounded flex items-center justify-center gap-2 hover:bg-primary transition-all duration-150 active:scale-[0.98] shadow-sm"
      >
        <Bot className="w-3.5 h-3.5" />
        <span>Ask Agent to Purchase</span>
      </button>
    </article>
  );
};
