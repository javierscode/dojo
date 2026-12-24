import type * as Api from "@dojo/api-schema";

export type IpcResponse = { status: number; body: unknown };

export type IpcHandler = (body: unknown) => Promise<IpcResponse>;

export interface IpcRegistry {
  register(channel: Api.Channel, handler: IpcHandler): void;
}
