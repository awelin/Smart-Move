import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';

/**
 * Activates the extension
 * @param {vscode.ExtensionContext} context
 */
export function activate(context: vscode.ExtensionContext) {
  const disposable = vscode.commands.registerCommand('Smart-Move.moveToFolder', async (uri: vscode.Uri | undefined, uris: readonly vscode.Uri[] | undefined) => {
    try {
      // 1️⃣ Collect all selected files/folders
      let sources: string[] = [];

      if (uris && uris.length > 0) {
        sources = uris.map(u => u.fsPath);
      } else if (uri) {
        sources = [uri.fsPath];
      } else {
        // Try to use active editor file if no files selected
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor) {
          console.log('Active editor found:', activeEditor.document.fileName, 'Scheme:', activeEditor.document.uri.scheme);
          if (activeEditor.document.uri.scheme === 'file') {
            sources = [activeEditor.document.uri.fsPath];
            console.log('Using file path:', activeEditor.document.uri.fsPath);
          } else if (activeEditor.document.uri.scheme === 'vscode-notebook-cell') {
            // Handle Jupyter notebook files - extract the actual notebook file path
            const notebookUri = activeEditor.document.uri.with({ scheme: 'file', query: '', fragment: '' });
            sources = [notebookUri.fsPath];
            console.log('Using notebook file path:', notebookUri.fsPath);
          } else if (activeEditor.document.uri.scheme.startsWith('vscode-')) {
            // Check for other VS Code virtual documents that might represent real files
            try {
              // Try to create a file URI from this one - works for some VS Code schemes
              const fileUri = activeEditor.document.uri.with({ scheme: 'file', query: '', fragment: '' });
              // Verify the file actually exists
              await fs.access(fileUri.fsPath);
              sources = [fileUri.fsPath];
              console.log('Using VS Code scheme file path:', fileUri.fsPath);
            } catch {
              vscode.window.showWarningMessage(`Cannot move this file type (scheme: ${activeEditor.document.uri.scheme}).`);
              return;
            }
          } else {
            vscode.window.showWarningMessage(`Cannot move this file type (scheme: ${activeEditor.document.uri.scheme}).`);
            return;
          }
        } else {
          vscode.window.showWarningMessage('No file is currently open.');
          return;
        }
      }

      // 2️⃣ Prompt user for the target folder
      const targetUris = await vscode.window.showOpenDialog({
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: 'Move Here'
      });
      if (!targetUris || targetUris.length === 0) {
        vscode.window.showInformationMessage('Move cancelled.');
        return;
      }

      const targetDir = targetUris[0].fsPath;

      // 3️⃣ Move each file safely
      let movedCount = 0;
      for (const sourcePath of sources) {
        const destination = path.join(targetDir, path.basename(sourcePath));

        try {
          // Avoid overwriting existing files
          await fs.access(destination);
          vscode.window.showWarningMessage(`Skipped: ${path.basename(sourcePath)} already exists.`);
        } catch {
          // File doesn't exist, safe to move
          await fs.rename(sourcePath, destination);
          movedCount++;
        }
      }

      // 4️⃣ Refresh explorer and show summary
      await vscode.commands.executeCommand('workbench.files.action.refreshFilesExplorer');
      if (movedCount > 0) {
        vscode.window.setStatusBarMessage(
          `✅ Moved ${movedCount} item(s) → ${path.basename(targetDir)}`,
          4000
        );
      } else {
        vscode.window.showInformationMessage('No items were moved.');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`Move failed: ${errorMessage}`);
    }
  });

  context.subscriptions.push(disposable);
}

/**
 * Deactivates the extension
 */
export function deactivate() {}
