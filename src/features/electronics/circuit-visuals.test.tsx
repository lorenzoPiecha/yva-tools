import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import App from "../../app/App";

afterEach(cleanup);
describe("Eletrônica visual", () => {
  it("simula circuitos e abre o identificador com o código informado", () => {
    render(
      <MemoryRouter initialEntries={["/ferramentas/simulador-circuitos"]}>
        <App />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("img", { name: /Esquema do divisor/ }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Circuito"), {
      target: { value: "555" },
    });
    expect(screen.getByRole("img", { name: /Onda quadrada/ })).toBeTruthy();
    const summary = screen.getByText("Buscar componente ou datasheet");
    fireEvent.click(summary);
    expect(
      (
        screen.getByLabelText(
          "Código ou nome do componente",
        ) as HTMLInputElement
      ).value,
    ).toBe("NE555");
    expect(
      screen
        .getByRole("link", { name: "Abrir identificador de componentes" })
        .getAttribute("href"),
    ).toContain("q=NE555");
  });
  it("mostra resposta RC e altera a leitura de frequência", () => {
    render(
      <MemoryRouter initialEntries={["/ferramentas/filtro-rc"]}>
        <App />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("img", { name: /Resposta em frequência/ }),
    ).toBeTruthy();
    const slider = screen.getByRole("slider", { name: /Frequência de teste/ });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByText(/fase -84/)).toBeTruthy();
  });
  it("mantém a busca recebida pelo identificador", () => {
    render(
      <MemoryRouter
        initialEntries={["/ferramentas/pesquisador-componentes?q=NE555"]}
      >
        <App />
      </MemoryRouter>,
    );
    expect(
      (screen.getByLabelText("Código, inscrição ou nome") as HTMLInputElement)
        .value,
    ).toBe("NE555");
  });
});
