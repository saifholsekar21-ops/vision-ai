export type WorkspaceRole='owner'|'admin'|'member'|'viewer';
export interface Workspace {id:string;name:string;slug:string;created_by:string;created_at:string;}
export interface VisionSource {id:string;workspace_id:string;name:string;source_type:'browser_camera'|'video_upload'|'rtsp'|'other';is_enabled:boolean;created_at:string;}
export interface DetectionSession {id:string;workspace_id:string;source_id:string|null;status:'running'|'paused'|'completed'|'failed';inference_provider:'browser'|'nvidia_nim'|'hybrid';started_at:string;ended_at:string|null;}
export interface DetectionEvent {id:string;workspace_id:string;session_id:string;event_type:string;object_class:string|null;label:string|null;confidence:number|null;occurred_at:string;}
