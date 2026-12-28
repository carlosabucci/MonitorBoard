import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Sem isso o DOM de um teste vaza para o seguinte e o `getByRole` acha dois nós.
afterEach(() => cleanup());
