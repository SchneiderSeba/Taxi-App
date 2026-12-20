import { useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';
import { createPaymentPreference } from '../payment.service';
import { useToast } from '../../../shared/ui/useToast';

type MercadoPagoButtonProps = {
  tripId: number;
};

export function MercadoPagoButton({ tripId }: MercadoPagoButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const { notify } = useToast();

  const handlePayment = async () => {
    setIsLoading(true);
    try {
      const checkoutUrl = await createPaymentPreference(tripId);
      window.location.assign(checkoutUrl);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No pudimos iniciar el pago.', 'error');
      setIsLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePayment}
      disabled={isLoading}
      className="ui-button ui-primary"
    >
      {isLoading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <CreditCard className="h-4 w-4" />}
      {isLoading ? 'Preparando pago...' : 'Pagar viaje'}
    </button>
  );
}
