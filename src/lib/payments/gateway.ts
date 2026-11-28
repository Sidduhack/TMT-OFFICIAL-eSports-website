/**
 * Payment gateway integration point.
 *
 * The platform deliberately ships with MANUAL payment verification: a player pays
 * by UPI, submits the transaction reference + screenshot, and a payment manager
 * approves it. No payment is ever marked successful just because proof was
 * uploaded, and there is no simulated gateway that pretends money moved.
 *
 * PhonePe Payment Gateway is the intended provider. It requires a merchant
 * account, KYC and server-side credentials, so the live integration is gated
 * behind environment configuration and a reviewed, signed request flow.
 */

export type CheckoutRequest = {
  registrationId: string;
  amountInPaise: number;
  redirectUrl: string;
  playerName: string;
  playerEmail: string;
};

export type CheckoutResult = { ok: true; redirectUrl: string } | { ok: false; reason: string };

export interface PaymentGateway {
  readonly id: string;
  readonly label: string;
  readonly enabled: boolean;
  createCheckout(request: CheckoutRequest): Promise<CheckoutResult>;
  verifyCallback(payload: unknown): Promise<{ verified: boolean; reference?: string }>;
}

export const manualGateway: PaymentGateway = {
  id: "manual_upi",
  label: "UPI transfer with proof verification",
  enabled: true,
  async createCheckout() {
    return {
      ok: false,
      reason:
        "Automatic checkout is disabled. Complete the UPI transfer and submit the transaction reference.",
    };
  },
  async verifyCallback() {
    return { verified: false };
  },
};

/**
 * Returns a real gateway only when every credential is present. Until PhonePe
 * onboarding is complete this returns null and the UI stays on manual proof.
 */
export function getPhonePeGateway(env: Record<string, string | undefined>): PaymentGateway | null {
  const merchantId = env.PHONEPE_MERCHANT_ID;
  const saltKey = env.PHONEPE_SALT_KEY;
  const saltIndex = env.PHONEPE_SALT_INDEX;
  if (!merchantId || !saltKey || !saltIndex) return null;

  return {
    id: "phonepe",
    label: "PhonePe Payment Gateway",
    enabled: false,
    async createCheckout() {
      return {
        ok: false,
        reason:
          "PhonePe credentials are configured but the checkout handshake has not been enabled for this deployment.",
      };
    },
    async verifyCallback() {
      // Signature verification must be implemented with the merchant salt before enabling.
      return { verified: false };
    },
  };
}

export function activeGateway(env: Record<string, string | undefined>): PaymentGateway {
  return getPhonePeGateway(env) ?? manualGateway;
}
