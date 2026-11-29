"""Logo e íconos de Zuma: carrito blanco sobre fondo azul.

Genera:
    logotipo.png            (512, el que se ve arriba a la izquierda y al cargar)
    icon-192.png · icon-512.png · icon-maskable-512.png
    apple-touch-icon.png (180) · favicon-32.png

Correr desde la carpeta "zuma":  python _icons.py
"""
from PIL import Image, ImageDraw
import os

BLANCO = (255, 255, 255, 255)
AZUL_ARRIBA = (59, 130, 246)    # azul vivo
AZUL_ABAJO = (29, 78, 216)      # azul profundo


def fondo(size, radio=0.23, transparente=True):
    """Cuadrado azul con degradé vertical y esquinas redondeadas."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 255))
    d = ImageDraw.Draw(grad)
    for y in range(size):
        t = y / max(1, size - 1)
        color = tuple(int(AZUL_ARRIBA[i] + (AZUL_ABAJO[i] - AZUL_ARRIBA[i]) * t) for i in range(3))
        d.line([(0, y), (size, y)], fill=color + (255,))
    if not transparente:
        img.paste(grad, (0, 0))
        return img
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1],
                                           radius=int(size * radio), fill=255)
    img.paste(grad, (0, 0), mask)
    return img


def trazo(d, puntos, grosor, color=BLANCO):
    """Línea con uniones y puntas redondeadas."""
    for a, b in zip(puntos, puntos[1:]):
        d.line([a, b], fill=color, width=grosor)
    for p in puntos:
        r = grosor / 2
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=color)


def carrito(d, caja, color=BLANCO):
    """Carrito de compras: manija, canasto y dos ruedas."""
    x0, y0, x1, y1 = caja
    w, h = x1 - x0, y1 - y0
    g = max(2, int(w * 0.088))
    P = lambda px, py: (x0 + w * px, y0 + h * py)

    # Canasto (trapecio)
    trazo(d, [P(0.31, 0.35), P(0.96, 0.35), P(0.87, 0.66), P(0.44, 0.66), P(0.31, 0.35)], g, color)
    # Manija: sale de la izquierda y termina en la esquina del canasto
    trazo(d, [P(0.05, 0.12), P(0.23, 0.12), P(0.31, 0.35)], g, color)
    # Ruedas
    r = w * 0.078
    for px in (0.53, 0.83):
        cx, cy = P(px, 0.85)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)


def icono(size, radio=0.23, sangrado=False, aire=0.13):
    """sangrado=True → fondo de borde a borde (iOS y maskable)."""
    img = fondo(size, radio, transparente=not sangrado)
    if sangrado:
        inner = int(size * (1 - 2 * aire))
        off = (size - inner) // 2
        caja = (off, off, off + inner, off + inner)
    else:
        m = int(size * aire)
        caja = (m, m, size - m, size - m)
    carrito(ImageDraw.Draw(img), caja)
    return img


def maskable(size):
    """Zona segura: el dibujo queda dentro del 80% central."""
    img = fondo(size, 0, transparente=False)
    inner = int(size * 0.78)
    off = (size - inner) // 2
    carrito(ImageDraw.Draw(img), (off, off, off + inner, off + inner))
    return img


if __name__ == "__main__":
    icono(512, 0.0, sangrado=True, aire=0.10).save("logotipo.png")
    icono(192).save("icon-192.png")
    icono(512).save("icon-512.png")
    icono(180, 0.0, sangrado=True, aire=0.10).save("apple-touch-icon.png")
    icono(32, 0.24, aire=0.10).save("favicon-32.png")
    maskable(512).save("icon-maskable-512.png")
    for n in ["logotipo.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png",
              "favicon-32.png", "icon-maskable-512.png"]:
        print(n, os.path.getsize(n), "bytes")
