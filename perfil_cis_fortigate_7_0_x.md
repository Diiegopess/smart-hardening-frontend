{
  "name": "CIS FortiGate 7.0.x Benchmark v1.2.0",
  "code": "CIS_FGT_70X_V120",
  "standard": "CIS",
  "description": "Perfil de endurecimiento basado en las recomendaciones del CIS FortiGate 7.0.x Benchmark v1.2.0.",
  "version": "1.2.0",
  "target_platform": "fortigate",
  "category": "compliance",
  "rules": [
    {
      "rule_id": "CIS-FGT-1.1",
      "title": "1.1 Ensure DNS server is configured",
      "description": "Garantiza que el firewall tenga configurado al menos un servidor DNS primario para la resolución de nombres.",
      "severity": "HIGH",
      "scope": "GLOBAL",
      "target_endpoint": "system/dns",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "primary",
            "operator": "not_empty",
            "description": "El servidor DNS primario no debe estar vacio."
          }
        ]
      },
      "remediation": "config system dns\n  set primary <ip>\nend",
      "rationale": "El equipo requiere resolucion DNS para servicios como FortiGuard y Security Fabric.",
      "category": "Network Settings",
      "compatibility": {
        "min_version": "7.0.0",
        "platforms": ["fortigate"]
      }
    },
    {
      "rule_id": "CIS-FGT-1.3",
      "title": "1.3 Disable all management related services on WAN port",
      "description": "Asegura que las interfaces expuestas a Internet (WAN) no permitan el acceso de administracion.",
      "severity": "CRITICAL",
      "scope": "VDOM",
      "target_endpoint": "system/interface",
      "condition": {
        "type": "collection",
        "target_path": "results",
        "identifier_field": "name",
        "filter": {
          "field": "role",
          "operator": "equals",
          "value": "wan"
        },
        "require_non_empty": false,
        "checks": [
          {
            "field": "allowaccess",
            "operator": "disjoint_tokens",
            "forbidden": ["http", "https", "ssh", "telnet"],
            "description": "La interfaz WAN no debe permitir HTTP, HTTPS, SSH o Telnet en allowaccess."
          }
        ]
      },
      "remediation": "config system interface\n  edit \"<nombre_interfaz_wan>\"\n    unselect allowaccess http https ssh telnet\n  next\nend",
      "rationale": "Exponer servicios de gestion a la WAN incrementa criticamente la superficie de ataque.",
      "category": "Network Settings"
    },
    {
      "rule_id": "CIS-FGT-2.1.1",
      "title": "2.1.1 Ensure 'Pre-Login Banner' is set",
      "description": "Exige que se muestre un banner de advertencia antes del inicio de sesion.",
      "severity": "LOW",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "pre-login-banner",
            "operator": "equals",
            "expected": "enable",
            "description": "El campo pre-login-banner debe estar en 'enable'."
          }
        ]
      },
      "remediation": "config system global\n  set pre-login-banner enable\nend",
      "category": "System Settings"
    },
    {
      "rule_id": "CIS-FGT-2.1.2",
      "title": "2.1.2 Ensure 'Post-Login-Banner' is set",
      "description": "Exige que se muestre un banner de advertencia despues de un inicio de sesion exitoso.",
      "severity": "LOW",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "post-login-banner",
            "operator": "equals",
            "expected": "enable",
            "description": "El campo post-login-banner debe estar en 'enable'."
          }
        ]
      },
      "remediation": "config system global\n  set post-login-banner enable\nend",
      "category": "System Settings"
    },
    {
      "rule_id": "CIS-FGT-2.1.4",
      "title": "2.1.4 Ensure correct system time is configured through NTP",
      "description": "Verifica que el servicio NTP este habilitado para sincronizar el tiempo del sistema.",
      "severity": "MEDIUM",
      "scope": "GLOBAL",
      "target_endpoint": "system/ntp",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "ntpsync",
            "operator": "equals",
            "expected": "enable",
            "description": "La sincronizacion NTP (ntpsync) debe estar habilitada."
          }
        ]
      },
      "remediation": "config system ntp\n  set ntpsync enable\nend",
      "rationale": "Sincronizar el reloj es critico para el registro preciso de eventos y validacion de certificados.",
      "category": "System Settings"
    },
    {
      "rule_id": "CIS-FGT-2.1.5",
      "title": "2.1.5 Ensure hostname is set",
      "description": "Verifica que el equipo tenga un nombre de host configurado.",
      "severity": "LOW",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "hostname",
            "operator": "not_empty",
            "description": "El hostname no debe estar vacio."
          },
          {
            "field": "hostname",
            "operator": "not_equals",
            "expected": "FortiGate",
            "description": "El hostname no debe ser el valor por defecto 'FortiGate'."
          }
        ]
      },
      "remediation": "config system global\n  set hostname <nombre_deseado>\nend",
      "category": "System Settings"
    },
    {
      "rule_id": "CIS-FGT-2.1.9",
      "title": "2.1.9 Enable Global Strong Encryption",
      "description": "Asegura que el cifrado fuerte (strong crypto) este habilitado globalmente.",
      "severity": "HIGH",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "strong-crypto",
            "operator": "equals",
            "expected": "enable",
            "description": "La opcion strong-crypto debe estar habilitada."
          }
        ]
      },
      "remediation": "config system global\n  set strong-crypto enable\nend",
      "rationale": "Evita el uso de algoritmos de cifrado debiles o deprecados en TLS y VPN.",
      "category": "System Settings"
    },
    {
      "rule_id": "CIS-FGT-2.2.1",
      "title": "2.2.1 Ensure 'Password Policy' is enabled",
      "description": "Verifica que la politica de contraseñas de administradores este habilitada.",
      "severity": "HIGH",
      "scope": "GLOBAL",
      "target_endpoint": "user/password-policy",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "status",
            "operator": "equals",
            "expected": "enable",
            "description": "El status de la politica de contraseñas debe ser 'enable'."
          }
        ]
      },
      "remediation": "config user password-policy\n  set status enable\nend",
      "category": "Password Policy"
    },
    {
      "rule_id": "CIS-FGT-2.2.2",
      "title": "2.2.2 Ensure administrator password retries and lockout time are configured",
      "description": "Valida la configuracion de bloqueos de administradores por intentos fallidos.",
      "severity": "MEDIUM",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "admin-lockout-threshold",
            "operator": "lte",
            "expected": 3,
            "description": "El limite de intentos fallidos (admin-lockout-threshold) debe ser 3 o menos."
          },
          {
            "field": "admin-lockout-duration",
            "operator": "gte",
            "expected": 60,
            "description": "La duracion del bloqueo (admin-lockout-duration) debe ser al menos 60 segundos."
          }
        ]
      },
      "remediation": "config system global\n  set admin-lockout-threshold 3\n  set admin-lockout-duration 60\nend",
      "rationale": "Protege contra ataques de fuerza bruta en el inicio de sesion.",
      "category": "Password Policy"
    },
    {
      "rule_id": "CIS-FGT-2.4.4",
      "title": "2.4.4 Ensure idle timeout time is configured",
      "description": "El cierre por inactividad de los administradores debe ocurrir en un tiempo seguro.",
      "severity": "MEDIUM",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "admintimeout",
            "operator": "lte",
            "expected": 5,
            "description": "admintimeout debe ser menor o igual a 5 minutos."
          }
        ]
      },
      "remediation": "config system global\n  set admintimeout 5\nend",
      "category": "Administrators"
    },
    {
      "rule_id": "CIS-FGT-2.4.7",
      "title": "2.4.7 Ensure default Admin ports are changed",
      "description": "Asegura que los puertos de administracion HTTP/HTTPS no usen los predeterminados (80/443).",
      "severity": "MEDIUM",
      "scope": "GLOBAL",
      "target_endpoint": "system/global",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "admin-sport",
            "operator": "not_equals",
            "expected": 443,
            "description": "El puerto HTTPS (admin-sport) no debe ser 443."
          },
          {
            "field": "admin-port",
            "operator": "not_equals",
            "expected": 80,
            "description": "El puerto HTTP (admin-port) no debe ser 80."
          }
        ]
      },
      "remediation": "config system global\n  set admin-sport <puerto_seguro>\n  set admin-port <puerto_distinto>\nend",
      "category": "Administrators"
    },
    {
      "rule_id": "CIS-FGT-3.2",
      "title": "3.2 Ensure that policies do not use 'ALL' as Service",
      "description": "Ninguna regla de firewall permisiva debe usar 'ALL' como servicio.",
      "severity": "HIGH",
      "scope": "VDOM",
      "target_endpoint": "firewall/policy",
      "condition": {
        "type": "collection",
        "target_path": "results",
        "identifier_field": "policyid",
        "filter": {
          "field": "action",
          "operator": "equals",
          "value": "accept"
        },
        "require_non_empty": false,
        "checks": [
          {
            "field": "service",
            "operator": "nested_property_not_in",
            "forbidden": ["ALL"],
            "description": "El campo service no debe contener el servicio generico 'ALL'."
          }
        ]
      },
      "remediation": "config firewall policy\n  edit <policy_id>\n  set service <servicio_especifico>\nnext\nend",
      "rationale": "El principio del minimo privilegio dicta permitir unicamente los protocolos y puertos requeridos.",
      "category": "Policy and Objects"
    },
    {
      "rule_id": "CIS-FGT-4.2.1",
      "title": "4.2.1 Ensure Antivirus Definition Push Updates are Configured",
      "description": "Asegura que el firewall consulte de forma automatica y regular las actualizaciones de antivirus.",
      "severity": "HIGH",
      "scope": "GLOBAL",
      "target_endpoint": "system.autoupdate/schedule",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "status",
            "operator": "equals",
            "expected": "enable",
            "description": "El auto-update (schedule status) debe estar en 'enable'."
          }
        ]
      },
      "remediation": "config system autoupdate schedule\n  set status enable\n  set frequency every\n  set time 01:00\nend",
      "category": "Security Profiles"
    },
    {
      "rule_id": "CIS-FGT-8.1.1",
      "title": "8.1.1 Enable Event Logging",
      "description": "Garantiza que el registro de eventos del sistema (Event Logging) este activado.",
      "severity": "HIGH",
      "scope": "VDOM",
      "target_endpoint": "log.memory/setting",
      "condition": {
        "type": "single_record",
        "target_path": "results",
        "checks": [
          {
            "field": "status",
            "operator": "equals",
            "expected": "enable",
            "description": "El status del logging local en memoria/disco debe ser 'enable'."
          }
        ]
      },
      "remediation": "config log memory setting\n  set status enable\nend",
      "rationale": "Los registros de eventos son criticos para la investigacion de incidentes y auditoria.",
      "category": "Logs and Reports"
    }
  ]
}