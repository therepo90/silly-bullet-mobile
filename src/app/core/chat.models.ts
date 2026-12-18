/** One piece of a file in upload-api; the parts joined in order are the original file. */
export interface AttachmentPart {
  readonly fileId: string;
  readonly size: number;
  readonly url: string;
}

export interface Attachment {
  readonly name: string;
  readonly mime: string;
  readonly size: number;
  /** Hex digest of the whole original file. */
  readonly sha256: string;
  readonly parts: readonly AttachmentPart[];
}

/** An attachment as the server takes it: it makes the addresses itself. */
export interface NewAttachment extends Omit<Attachment, 'parts'> {
  readonly parts: readonly Omit<AttachmentPart, 'url'>[];
}

export interface Message {
  readonly id: number;
  /** Grows with every change of any message. */
  readonly revision: number;
  /** Chosen by the sender, so that a retried send does not create a second message. */
  readonly clientId: string;
  readonly deviceId: string;
  readonly deviceName: string;
  readonly text: string;
  readonly attachment: Attachment | null;
  readonly createdAt: string;
  readonly editedAt: string | null;
}

export interface Deletion {
  readonly id: number;
  readonly revision: number;
}

/** A message on its way to the server. */
export interface Outgoing {
  readonly clientId: string;
  readonly text: string;
  readonly file?: File;
  readonly sentBytes: number;
  /** Undefined while it is being sent. */
  readonly error?: string;
  /** Set once the file is in upload-api: a retry must not send it again. */
  readonly attachment?: NewAttachment;
}

export interface UploadGrant {
  readonly token: string;
  readonly uploadUrl: string;
  readonly partBytes: number;
}

export interface SessionAnswer {
  readonly token: string;
  readonly user: { readonly email: string };
}
