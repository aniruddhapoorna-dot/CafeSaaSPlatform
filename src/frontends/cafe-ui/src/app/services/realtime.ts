import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { Order } from './models';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface OrderHubOptions {
  /** Admin: supply the JWT. Customers connect anonymously. */
  accessToken?: () => string | null;
  onCreated?: (order: Order) => void;
  onUpdated?: (order: Order) => void;
  onState?: (state: ConnectionState) => void;
  /** Fires after the first connect and after every automatic reconnect. */
  onConnected?: (hub: HubConnection) => void;
}

export interface OrderHubHandle {
  stop(): void;
}

/**
 * Opens /hubs/orders with automatic reconnect. If the very first connect fails
 * (server restarting, flaky network) it keeps retrying every 5 seconds until stopped.
 */
export function connectOrderHub(options: OrderHubOptions): OrderHubHandle {
  let stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const builder = new HubConnectionBuilder()
    .withUrl('/hubs/orders', {
      accessTokenFactory: () => options.accessToken?.() ?? ''
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 20000, 30000])
    .configureLogging(LogLevel.Warning);

  const hub = builder.build();

  hub.on('OrderCreated', (order: Order) => options.onCreated?.(order));
  hub.on('OrderUpdated', (order: Order) => options.onUpdated?.(order));

  hub.onreconnecting(() => options.onState?.('reconnecting'));
  hub.onreconnected(() => {
    options.onState?.('live');
    options.onConnected?.(hub);
  });
  hub.onclose(() => {
    if (!stopped) {
      options.onState?.('offline');
      scheduleRetry();
    }
  });

  async function start(): Promise<void> {
    if (stopped || hub.state !== HubConnectionState.Disconnected) return;
    options.onState?.('connecting');
    try {
      await hub.start();
      if (stopped) {
        await hub.stop();
        return;
      }
      options.onState?.('live');
      options.onConnected?.(hub);
    } catch {
      options.onState?.('offline');
      scheduleRetry();
    }
  }

  function scheduleRetry(): void {
    if (stopped) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => void start(), 5000);
  }

  void start();

  return {
    stop() {
      stopped = true;
      clearTimeout(retryTimer);
      void hub.stop();
    }
  };
}
