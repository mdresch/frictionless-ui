import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ThemeProvider,
  Typography,
  createTheme,
} from "@mui/material";
import React from "react";
import type { ProviderRenderProps } from "./types";

const muiTheme = createTheme({
  palette: {
    mode: "light",
  },
});

export const MuiAdapter: React.FC<ProviderRenderProps> = ({
  slot,
  experience,
  onPrimaryAction,
  onTriggerFallbackReauth,
}) => {
  return (
    <ThemeProvider theme={muiTheme}>
      {slot.fallbackActive ? (
        <Alert
          severity="warning"
          role="status"
          data-provider="mui"
          data-slot={slot.capabilityId}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={onTriggerFallbackReauth}
            >
              Re-verify with RPAS
            </Button>
          }
        >
          <AlertTitle>MUI Accessible Fallback ({slot.componentName})</AlertTitle>
          Protected audit data and execution are blocked.{" "}
          {slot.fallbackReason ?? ""}
        </Alert>
      ) : (
        <Paper
          variant="outlined"
          sx={{ p: 2 }}
          data-provider="mui"
          data-slot={slot.capabilityId}
          aria-label="MUI Audit Ledger Surface"
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              mb: 1.5,
            }}
          >
            <Typography variant="h6" component="h3">
              MUI Enterprise Audit Ledger ({slot.componentName})
            </Typography>
            <Chip
              label={`Scope: ${experience.intent.actionClass}`}
              color="primary"
              size="small"
            />
          </Box>
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table size="small" aria-label="Redacted Audit Entries">
              <TableHead>
                <TableRow>
                  <TableCell>Correlation ID</TableCell>
                  <TableCell>Stage</TableCell>
                  <TableCell>Decision Ref</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell>{experience.correlationId}</TableCell>
                  <TableCell>{experience.currentStage}</TableCell>
                  <TableCell>
                    {experience.authorizationDecisionRef ?? "none"}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ mt: 1.5 }}>
            <Button variant="contained" size="small" onClick={onPrimaryAction}>
              Verify Audit Trail
            </Button>
          </Box>
        </Paper>
      )}
    </ThemeProvider>
  );
};

export default MuiAdapter;
