"use client";

import React, { useState, useMemo } from "react";
import { Product, ProductCategory } from "@/types/product";
import { ProductCard } from "./ProductCard";
import { Search, SlidersHorizontal, PackageCheck } from "lucide-react";

interface MarketplaceCatalogProps {
  products: Product[];
  onSelectProductForAgent: (product: Product) => void;
}

export const MarketplaceCatalog: React.FC<MarketplaceCatalogProps> = ({
  products,
  onSelectProductForAgent,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>("all");
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc" | "stock">("featured");

  const categories: { id: ProductCategory; label: string }[] = [
    { id: "all", label: "All Items" },
    { id: "electronics", label: "Electronics" },
    { id: "wearables", label: "Wearables" },
    { id: "accessories", label: "Accessories" },
  ];

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        const matchesCategory =
          selectedCategory === "all" || p.category === selectedCategory;
        const q = searchQuery.toLowerCase();
        const matchesQuery =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q));
        return matchesCategory && matchesQuery;
      })
      .sort((a, b) => {
        if (sortBy === "price-asc") return a.price - b.price;
        if (sortBy === "price-desc") return b.price - a.price;
        if (sortBy === "stock") return b.inventory - a.inventory;
        return 0;
      });
  }, [products, searchQuery, selectedCategory, sortBy]);

  return (
    <section className="w-full h-full flex flex-col overflow-y-auto p-4 gap-4 bg-background">
      {/* Header & Search */}
      <header className="flex flex-col gap-3 pb-3 border-b border-outline-variant/40">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <h1 className="font-headline text-lg font-bold text-primary">
              Marketplace Catalog
            </h1>
            <span className="bg-surface-container px-2 py-0.5 rounded text-[11px] font-mono text-on-surface-variant border border-outline-variant/30">
              {filteredProducts.length} items
            </span>
          </div>

          <div className="flex items-center gap-2 bg-surface-container px-2.5 py-1.5 rounded border border-outline-variant/30 focus-within:border-primary/50 transition-colors">
            <Search className="w-3.5 h-3.5 text-on-surface-variant" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Query SKU or name..."
              className="bg-transparent border-none text-xs font-mono text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none w-28 sm:w-36"
            />
          </div>
        </div>

        {/* Category Pills & Sorting */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 text-xs">
          <div className="flex items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 rounded font-mono text-[11px] transition-all shrink-0 ${
                  selectedCategory === cat.id
                    ? "bg-primary text-on-primary font-bold shadow-sm"
                    : "bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-outline-variant/30"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 text-[11px] font-mono shrink-0 text-on-surface-variant">
            <SlidersHorizontal className="w-3 h-3 text-outline" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-surface-container border border-outline-variant/30 text-on-surface text-[11px] rounded px-1.5 py-0.5 focus:outline-none focus:border-primary font-mono cursor-pointer"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="stock">Highest Stock</option>
            </select>
          </div>
        </div>
      </header>

      {/* Product Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 pb-8">
        {filteredProducts.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onAskAgent={onSelectProductForAgent}
          />
        ))}

        {filteredProducts.length === 0 && (
          <div className="col-span-full py-16 text-center text-on-surface-variant font-mono text-xs flex flex-col items-center justify-center gap-2">
            <PackageCheck className="w-8 h-8 text-outline opacity-50" />
            <p>No products matching &quot;{searchQuery}&quot;</p>
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("all");
              }}
              className="text-primary hover:underline mt-2"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
