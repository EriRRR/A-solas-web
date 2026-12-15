# Especificación de Seguridad Firestore — A Solas

## 1. Invariantes de Datos
1. **Aislamiento de Usuario**: Ningún usuario puede leer, listar o modificar `/users/{userId}` de otro usuario.
2. **Privacidad de Pareja (Máximo 2 integrantes)**: Solo los `uid` presentes en `couples/{coupleId}.memberUids` (array de tamaño máximo 2) pueden leer o escribir en cualquier subcolección bajo `/couples/{coupleId}/`.
3. **Invitaciones Seguras**: Las invitaciones `/coupleInvites/{inviteCode}` no pueden listarse globalmente (`allow list` restringido al creador `ownerUid`). Un usuario autenticado solo puede reclamar una invitación activa (`active == true`) pasando `active` a `false` y registrando su `claimedByUid == request.auth.uid`.
4. **Integridad de Identidad y Campos**: Todos los documentos validan tipos, tamaños máximos de cadenas y arrays, y evitan campos no declarados ("shadow fields").
5. **Validación de Subcolecciones**: Todas las subcolecciones bajo `/couples/{coupleId}/` validan `coupleId == coupleId` y verifican membresía en el documento padre `/couples/{coupleId}`.

## 2. Payloads "Dirty Dozen" (12 Vectores de Ataque Bloqueados)
1. **Spoof de `userId` en `/users/{otherUid}`**: Crear o actualizar perfil con `userId != request.auth.uid` → `PERMISSION_DENIED`.
2. **Scraping de `/users`**: Ejecutar `list` sobre `/users` sin filtro de dueño → `PERMISSION_DENIED`.
3. **Shadow Field Injection en `/users/{uid}`**: Enviar campo fantasma `isAdmin: true` → `PERMISSION_DENIED`.
4. **Scraping de `/coupleInvites`**: Ejecutar `list` sobre `/coupleInvites` de otros dueños → `PERMISSION_DENIED`.
5. **Reclamo duplicado de invitación**: Intentar reclamar `/coupleInvites/{code}` cuando `active == false` → `PERMISSION_DENIED`.
6. **Exceder límite de 2 miembros en `/couples/{coupleId}`**: Intentar añadir un tercer UID en `memberUids` (`size() == 3`) → `PERMISSION_DENIED`.
7. **Inyección de ID gigante**: Intentar crear documento con ID de 500 caracteres o caracteres inválidos → `PERMISSION_DENIED`.
8. **Lectura no autorizada de subcolección**: Usuario ajeno a `memberUids` intenta leer `/couples/{coupleId}/fantasies` → `PERMISSION_DENIED`.
9. **Falsificación de `coupleId` en subcolección**: Miembro de pareja A intenta escribir en `/couples/A/wishlistItems` con `coupleId: "B"` → `PERMISSION_DENIED`.
10. **Denial of Wallet (texto de 1MB en título/notas)**: Enviar `title` de 10,000 caracteres → `PERMISSION_DENIED`.
11. **Mutación de cupón ya canjeado**: Intentar revertir un cupón con `status: "REDEEMED"` a `"AVAILABLE"` → `PERMISSION_DENIED`.
12. **Falsificación de `ownerUid` en `/couples/{coupleId}`**: Cambiar `ownerUid` o `partnerOneUid` en un update → `PERMISSION_DENIED`.
