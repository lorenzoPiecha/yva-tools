import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ResistorPreview } from "./ResistorPreview";

describe("ResistorPreview", () => {
  it("updates the visible band colors when the selection changes", () => {
    const { rerender, container } = render(
      <ResistorPreview bands={["Amarelo", "Violeta", "Vermelho", "Ouro"]} />,
    );
    expect(
      screen.getByRole("img", {
        name: /4 faixas: Amarelo, Violeta, Vermelho, Ouro/,
      }),
    ).toBeTruthy();
    rerender(
      <ResistorPreview
        bands={["Marrom", "Preto", "Preto", "Vermelho", "Marrom", "Azul"]}
      />,
    );
    expect(
      screen.getByRole("img", {
        name: /6 faixas: Marrom, Preto, Preto, Vermelho, Marrom, Azul/,
      }),
    ).toBeTruthy();
    expect(container.querySelector('rect[fill="#2867c7"]')).toBeTruthy();
  });
});
