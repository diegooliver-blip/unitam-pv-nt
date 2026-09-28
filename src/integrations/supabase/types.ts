export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      /** KIOSKO VIEJO (PRUEBA 1). `20260927090000_revocar_pedidos_anon.sql` le quitó
       *  todo acceso a anon/authenticated y la BORRA si estaba vacía: puede no
       *  existir. Nada de PRUEBA 2 la usa; los pedidos viven en `pv_pedidos`. */
      pedidos: {
        Row: {
          bordado: Json;
          cliente_nombre: string;
          consentimiento: boolean;
          created_at: string;
          entrega: Json;
          firma_base64: string | null;
          folio: string;
          id: string;
          items: Json;
          sucursal: string;
          total: number;
          whatsapp: string;
        };
        Insert: {
          bordado?: Json;
          cliente_nombre: string;
          consentimiento?: boolean;
          created_at?: string;
          entrega?: Json;
          firma_base64?: string | null;
          folio: string;
          id?: string;
          items?: Json;
          sucursal: string;
          total?: number;
          whatsapp: string;
        };
        Update: {
          bordado?: Json;
          cliente_nombre?: string;
          consentimiento?: boolean;
          created_at?: string;
          entrega?: Json;
          firma_base64?: string | null;
          folio?: string;
          id?: string;
          items?: Json;
          sucursal?: string;
          total?: number;
          whatsapp?: string;
        };
        Relationships: [];
      };
      pv_bitacora: {
        Row: {
          detalle: Json;
          en: string;
          folio: string | null;
          id: number;
          llave_idempotencia: string;
          registrado_en: string;
          request_id: string | null;
          sucursal: string;
          tipo: string;
        };
        Insert: {
          detalle?: Json;
          en: string;
          folio?: string | null;
          id?: never;
          llave_idempotencia: string;
          registrado_en?: string;
          request_id?: string | null;
          sucursal: string;
          tipo: string;
        };
        Update: {
          detalle?: Json;
          en?: string;
          folio?: string | null;
          id?: never;
          llave_idempotencia?: string;
          registrado_en?: string;
          request_id?: string | null;
          sucursal?: string;
          tipo?: string;
        };
        Relationships: [];
      };
      pv_evidencia_firma: {
        Row: {
          consentimiento_aceptado_en: string;
          consentimiento_sha256_texto: string;
          consentimiento_version: string;
          folio_provisional: string;
          pedido_id: string;
          recibido_en: string;
          sha256_params: string;
          sha256_posicion: string;
          sha256_preview: string;
          sha256_trazo: string;
          timestamp_cliente: string;
        };
        Insert: {
          consentimiento_aceptado_en: string;
          consentimiento_sha256_texto: string;
          consentimiento_version: string;
          folio_provisional: string;
          pedido_id: string;
          recibido_en?: string;
          sha256_params: string;
          sha256_posicion: string;
          sha256_preview: string;
          sha256_trazo: string;
          timestamp_cliente: string;
        };
        Update: {
          consentimiento_aceptado_en?: string;
          consentimiento_sha256_texto?: string;
          consentimiento_version?: string;
          folio_provisional?: string;
          pedido_id?: string;
          recibido_en?: string;
          sha256_params?: string;
          sha256_posicion?: string;
          sha256_preview?: string;
          sha256_trazo?: string;
          timestamp_cliente?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pv_evidencia_firma_pedido_id_fkey";
            columns: ["pedido_id"];
            isOneToOne: true;
            referencedRelation: "pv_pedidos";
            referencedColumns: ["id"];
          },
        ];
      };
      pv_folios: {
        Row: {
          actualizado_en: string;
          serie: string;
          ultimo: number;
        };
        Insert: {
          actualizado_en?: string;
          serie: string;
          ultimo?: number;
        };
        Update: {
          actualizado_en?: string;
          serie?: string;
          ultimo?: number;
        };
        Relationships: [];
      };
      pv_pagos: {
        Row: {
          autorizacion: string;
          clave: string;
          id: number;
          importe: number;
          pedido_id: string;
          referencia: string;
        };
        Insert: {
          autorizacion?: string;
          clave: string;
          id?: never;
          importe: number;
          pedido_id: string;
          referencia?: string;
        };
        Update: {
          autorizacion?: string;
          clave?: string;
          id?: never;
          importe?: number;
          pedido_id?: string;
          referencia?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pv_pagos_pedido_id_fkey";
            columns: ["pedido_id"];
            isOneToOne: false;
            referencedRelation: "pv_pedidos";
            referencedColumns: ["id"];
          },
        ];
      };
      pv_partidas: {
        Row: {
          bordados: Json;
          cantidad: number;
          id: number;
          lista: string;
          modelo: string;
          partida_id: string;
          pedido_id: string;
          precio_unitario: number;
          sku: string;
          talla: string;
        };
        Insert: {
          bordados?: Json;
          cantidad: number;
          id?: never;
          lista: string;
          modelo: string;
          partida_id: string;
          pedido_id: string;
          precio_unitario: number;
          sku: string;
          talla: string;
        };
        Update: {
          bordados?: Json;
          cantidad?: number;
          id?: never;
          lista?: string;
          modelo?: string;
          partida_id?: string;
          pedido_id?: string;
          precio_unitario?: number;
          sku?: string;
          talla?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pv_partidas_pedido_id_fkey";
            columns: ["pedido_id"];
            isOneToOne: false;
            referencedRelation: "pv_pedidos";
            referencedColumns: ["id"];
          },
        ];
      };
      pv_pedidos: {
        Row: {
          agente: string;
          anticipo_minimo: number;
          apartado: number;
          avisos: Json;
          cliente_clave: string;
          cliente_nombre: string;
          creado_en: string;
          entrega: Json;
          folio: string;
          huella_solicitud: string;
          id: string;
          iva: number;
          levantado_en: string;
          lista: string;
          llave_idempotencia: string;
          metodo_pago: string;
          observaciones: string;
          opciones: Json;
          regimen_fiscal: string;
          registro: Json;
          request_id: string | null;
          rfc: string;
          serie: string;
          subtotal: number;
          sucursal: string;
          tasa_iva: number;
          total: number;
          total_firmado: number;
          uso_cfdi: string;
          usuario_id: string | null;
        };
        Insert: {
          agente?: string;
          anticipo_minimo: number;
          apartado: number;
          avisos?: Json;
          cliente_clave?: string;
          cliente_nombre: string;
          creado_en?: string;
          entrega: Json;
          folio: string;
          huella_solicitud: string;
          id?: string;
          iva: number;
          levantado_en: string;
          lista: string;
          llave_idempotencia: string;
          metodo_pago: string;
          observaciones?: string;
          opciones: Json;
          regimen_fiscal?: string;
          registro: Json;
          request_id?: string | null;
          rfc?: string;
          serie: string;
          subtotal: number;
          sucursal: string;
          tasa_iva: number;
          total: number;
          total_firmado: number;
          uso_cfdi?: string;
          usuario_id?: string | null;
        };
        Update: {
          agente?: string;
          anticipo_minimo?: number;
          apartado?: number;
          avisos?: Json;
          cliente_clave?: string;
          cliente_nombre?: string;
          creado_en?: string;
          entrega?: Json;
          folio?: string;
          huella_solicitud?: string;
          id?: string;
          iva?: number;
          levantado_en?: string;
          lista?: string;
          llave_idempotencia?: string;
          metodo_pago?: string;
          observaciones?: string;
          opciones?: Json;
          regimen_fiscal?: string;
          registro?: Json;
          request_id?: string | null;
          rfc?: string;
          serie?: string;
          subtotal?: number;
          sucursal?: string;
          tasa_iva?: number;
          total?: number;
          total_firmado?: number;
          uso_cfdi?: string;
          usuario_id?: string | null;
        };
        Relationships: [];
      };
      relevo_logo: {
        Row: {
          creado_en: string;
          data_url: string;
          nombre: string;
          sesion: string;
        };
        Insert: {
          creado_en?: string;
          data_url: string;
          nombre?: string;
          sesion: string;
        };
        Update: {
          creado_en?: string;
          data_url?: string;
          nombre?: string;
          sesion?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      pv_guardar_pedido: {
        Args: { p_evento: Json; p_registro: Json };
        Returns: Json;
      };
      pv_siguiente_folio: {
        Args: { p_serie: string };
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
