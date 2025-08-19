import { ScrollViewStyleReset } from 'expo-router/html';

export default function Html({ children }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-ag" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1.00001,viewport-fit=cover"
        />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}