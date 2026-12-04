import { describe, expect, it } from "vitest"

import { PRODUCTS } from "@/config/products"

describe("PRODUCTS", () => {
  it("exposes exactly the three product keys", () => {
    expect(Object.keys(PRODUCTS).sort()).toEqual(["books", "culinary", "therapy"])
  })

  it("uses Portuguese public routes", () => {
    expect(PRODUCTS.therapy.path).toBe("/psicoterapia")
    expect(PRODUCTS.books.path).toBe("/livros")
    expect(PRODUCTS.culinary.path).toBe("/mesa")
  })
})
