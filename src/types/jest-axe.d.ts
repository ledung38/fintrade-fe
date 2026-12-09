declare module "jest-axe" {
  export function axe(
    html: Element | string,
    options?: Record<string, unknown>,
  ): Promise<unknown>;
  export const toHaveNoViolations: Record<string, unknown>;
}

declare module "jest-axe/extend-expect";

declare namespace jest {
  interface Matchers<R> {
    toHaveNoViolations(): R;
  }
}
