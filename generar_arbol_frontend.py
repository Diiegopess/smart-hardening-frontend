from pathlib import Path

# Carpetas y archivos de entorno frontend a omitir
IGNORED_PATTERNS = {
    ".git",
    "node_modules",
    ".next",
    ".turbo",
    "dist",
    "build",
    "coverage",
    ".idea",
    ".vscode",
    ".DS_Store",
}

HEADER_SRC = """estructura del frontend (SRC)

"""

HEADER_TESTS = """estructura de pruebas del frontend (TESTS)

"""


def build_tree(dir_path: Path, prefix: str = "") -> list[str]:
    lines = []
    items = [
        item for item in dir_path.iterdir()
        if item.name not in IGNORED_PATTERNS
    ]
    # Carpetas primero, luego orden alfabético
    items.sort(key=lambda p: (not p.is_dir(), p.name.lower()))

    total = len(items)
    for idx, item in enumerate(items):
        is_last = (idx == total - 1)
        connector = "└── " if is_last else "├── "
        display_name = f"{item.name}/" if item.is_dir() else item.name

        lines.append(f"{prefix}{connector}{display_name}")

        if item.is_dir():
            extension = "    " if is_last else "│   "
            lines.extend(build_tree(item, prefix + extension))

    return lines


def export_directory_tree(target_dir_name: str, output_filename: str, header: str) -> bool:
    target_path = Path.cwd() / target_dir_name

    if not target_path.exists() or not target_path.is_dir():
        return False

    tree_lines = [f"{target_dir_name}/"] + build_tree(target_path)

    with open(output_filename, "w", encoding="utf-8") as f:
        f.write(header)
        f.write("\n".join(tree_lines) + "\n")

    print(f"Archivo generado: {output_filename}")
    return True


def main():
    # 1. Exportar src/
    if not export_directory_tree("src", "estructura_src.txt", HEADER_SRC):
        print("Aviso: No se encontró la carpeta 'src/' en el directorio actual.")

    # 2. Exportar pruebas (busca nombres comunes en frontend: tests, test, __tests__)
    posibles_rutas_test = ["tests", "test", "__tests__", "src/__tests__"]
    encontrado = False

    for test_dir in posibles_rutas_test:
        if (Path.cwd() / test_dir).is_dir():
            export_directory_tree(test_dir, "estructura_tests_frontend.txt", HEADER_TESTS)
            encontrado = True
            break

    if not encontrado:
        print("Aviso: No se encontró carpeta de tests raíz (tests/, test/ o __tests__/). Si tus tests están dentro de cada módulo en 'src/', ya quedaron incluidos en 'estructura_src.txt'.")


if __name__ == "__main__":
    main()