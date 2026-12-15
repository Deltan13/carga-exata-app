# Carga Exata

Aplicativo Android/iOS para estimar o crédito necessário para recarregar veículos elétricos em eletropostos.

## Funcionalidades da versão 1.3.1

- Cadastro de vários veículos e alternância entre eles.
- Cadastro de eletropostos com preço por kWh e taxa de ativação.
- Cálculo do crédito estimado considerando a capacidade da bateria, o percentual de carga inicial e o percentual desejado ao sair.
- Consideração de uma margem inicial de 10% para perdas na transferência de energia.
- Desconto do saldo já existente no aplicativo do eletroposto.
- Histórico de estimativas e calibração do fator de perdas.
- Armazenamento local no aparelho (AsyncStorage), sem necessidade de conta ou servidor.

## Regra de cálculo

A capacidade nominal da bateria é ajustada pelo fator de perdas configurado. A energia estimada é calculada pela diferença entre o percentual final e inicial da bateria. O custo considera o preço por kWh e eventual taxa de ativação, descontando o saldo informado no aplicativo do eletroposto.

A calibração utiliza os dados reais de recarga informados para ajustar o fator de perdas utilizado nos cálculos seguintes.

## Desenvolvimento

Requer Node.js e npm.

```bash
npm install
npx expo start
```

## Gerar APK Android

O projeto utiliza Expo Application Services (EAS Build). Para gerar um APK de distribuição interna:

```bash
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

Consulte `eas.json` para os perfis de build. Não publique arquivos de credenciais, chaves de assinatura ou tokens no repositório.

## Licença

Este projeto está sob a licença MIT. Consulte o arquivo `LICENSE`.

## Funcionalidades em desenvolvimento na versão 1.3.1

- Convite único e opcional para apoiar o projeto após sete dias desde a primeira abertura desta versão.
- Seção de apoio com QR Code Pix e cópia da chave.
- Comunicados remotos lidos de `notifications.json` ao abrir o app, ao retornar ao primeiro plano e periodicamente enquanto estiver aberto.
- Verificação de nova versão por `version.json`, com download do APK e encaminhamento ao instalador oficial do Android.
- A aba de navegação anteriormente chamada “Histórico” passa a se chamar “Calibração”; o conteúdo permanece o mesmo.

### Publicar uma atualização

1. Gere o APK com `eas build --platform android --profile preview`.
2. Publique o arquivo na página de Releases do GitHub com o nome `Carga-Exata.apk`.
3. Atualize `version.json` com a nova versão, `versionCode`, URL do APK e notas da versão.

O instalador do Android continua responsável por confirmar e executar a instalação. Dependendo das configurações do aparelho, o usuário poderá precisar autorizar a instalação de fontes externas para o Carga Exata.

### Publicar um comunicado

Edite `notifications.json` seguindo este formato:

```json
{
  "items": [
    {
      "id": "aviso-2026-01",
      "title": "Título do comunicado",
      "message": "Texto que aparecerá no aplicativo.",
      "active": true,
      "startsAt": "2026-12-15T00:00:00-03:00",
      "endsAt": "2027-01-15T23:59:59-03:00"
    }
  ]
}
```

Cada comunicado é exibido uma vez por instalação do aplicativo. Para exibir outro comunicado, use um `id` novo.
